import { Injectable, Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { OpenAIEmbeddings, ChatOpenAI } from '@langchain/openai';
import { PineconeStore } from '@langchain/pinecone';
import { Pinecone } from '@pinecone-database/pinecone';
import {
  Runnable,
  RunnableMap,
  RunnableSequence,
} from '@langchain/core/runnables';
import {
  StringOutputParser,
  StructuredOutputParser,
} from '@langchain/core/output_parsers';
import { PrismaService } from 'src/prisma.service';
import { z } from 'zod';
import {
  debugPrompt,
  draftMethodQueriesPromptTemplate,
  extractDataPromptTemplate,
  extractMethodsPromptTemplate,
  draftDataQueriesPromptTemplate,
  masterModelZodSchema,
  vaidateMethodsPromptTemplate,
  mergeInsideJSONPromptTemplate,
} from './constants';
import { Document } from '@langchain/core/documents';
import { AIMessage } from '@langchain/core/messages';

export interface RAGResponseSource {
  id: number;
  filename: string;
  fileType: string;
  chunkIndex: number;
  excerpt: string;
}

export interface RAGResponse {
  query: string;
  response: string;
  timestamp: string;
}

type RagPayload = {
  masterModel: object;
  instructions: string;
  context: string;
  dataExtraction: string;
  methodsExtraction: string;
  queries: string[];
};

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);
  private pinecone: Pinecone;
  private vectorStore: PineconeStore;
  private embeddings: OpenAIEmbeddings;
  private llm: ChatOpenAI;

  constructor(private prisma: PrismaService) {
    // Initialize Pinecone
    this.pinecone = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY || '',
    });

    // Initialize OpenAI Embeddings
    this.embeddings = new OpenAIEmbeddings({
      openAIApiKey: process.env.OPENAI_API_KEY || '',
      model: 'text-embedding-3-small',
      modelName: 'text-embedding-3-small',
      dimensions: 1024,
    });

    // Initialize ChatOpenAI for generation
    this.llm = new ChatOpenAI({
      openAIApiKey: process.env.OPENAI_API_KEY || '',
      modelName: 'gpt-4o-mini',
      temperature: 0.7,
      maxTokens: 1000, // Default max tokens
    });

    // Initialize Pinecone vector store
    this.initializeVectorStore();
  }

  private async initializeVectorStore() {
    const indexName = process.env.PINECONE_INDEX_NAME || 'documents';
    const pineconeIndex = this.pinecone.index(indexName);

    this.vectorStore = await PineconeStore.fromExistingIndex(this.embeddings, {
      pineconeIndex,
    });
  }

  private generateContextFromDocs(docs: Document[]) {
    return docs
      .map((doc: any, index: number) => {
        const metadata = doc.metadata || {};
        return `Document ${index + 1} (${metadata.filename || 'Unknown'}): ${doc.pageContent}`;
      })
      .join('\n\n---\n\n');
  }

  async generateRagAnswerToQuery(
    query: string,
    previousContext: string = '',
    maxTokens: number = 1000,
  ): Promise<{ newContext: string; response: string }> {
    if (!this.vectorStore) {
      await this.initializeVectorStore();
    }
    this.logger.log(
      `Generating RAG response for query: ${query} with maxTokens: ${maxTokens}`,
    );

    // Update LLM with custom maxTokens for this request
    const customLLM = new ChatOpenAI({
      openAIApiKey: process.env.OPENAI_API_KEY || '',
      modelName: 'gpt-4o-mini',
      temperature: 0.7,
      maxTokens,
    });

    // Step 1: Retrieve relevant documents from Pinecone
    const relevantDocs = await this.vectorStore.similaritySearch(query, 5);

    // Step 2: Format the context from retrieved documents
    const combinedContext = [
      previousContext,
      ...this.generateContextFromDocs(relevantDocs),
    ].join('\n');

    // LLM call
    const subChain = RunnableSequence.from([
      {
        query: (input: { query: string; context: string }) => input.query,
        context: (input: { query: string; context: string }) => input.context,
      },
      extractMethodsPromptTemplate,
      customLLM,
      (output: AIMessage) => output.content,
      new StringOutputParser(),
    ]);

    const response = await subChain.invoke({ query, context: combinedContext });
    return { response, newContext: combinedContext };
  }

  async handleQueries(
    queries: string[],
    baseContext: string,
    sseSubject?: Subject<MessageEvent>,
  ): Promise<string> {
    let context = baseContext;
    let wholeResponse = '';
    for (const query of queries) {
      // Send SSE event for each query being processed
      if (sseSubject) {
        sseSubject.next({
          data: JSON.stringify({
            type: 'query',
            query: query,
            timestamp: new Date().toISOString(),
          }),
        } as MessageEvent);
      }

      const { response, newContext } = await this.generateRagAnswerToQuery(
        query,
        context,
      );
      context = newContext;
      wholeResponse = wholeResponse.concat('\n').concat(response);
    }
    return wholeResponse;
  }

  async generateReferential(customizationQuery: string): Promise<RAGResponse> {
    try {
      // Ensure vector store is initialized
      if (!this.vectorStore) {
        await this.initializeVectorStore();
      }

      this.logger.log(`Generating referential`);

      // 1. Create LLM with custom maxTokens for this request
      const customLLM = new ChatOpenAI({
        openAIApiKey: process.env.OPENAI_API_KEY || '',
        modelName: 'gpt-4o-mini',
        temperature: 0.7,
        maxTokens: 1000,
      });

      const finalLLM = new ChatOpenAI({
        openAIApiKey: process.env.OPENAI_API_KEY || '',
        modelName: 'gpt-4o-mini',
        temperature: 0.7,
        maxTokens: 2000,
      });

      //2. Load master model from database
      const masterModel = (await this.prisma.common.findMany())[0]
        .SellingModelReference;

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const parser = StructuredOutputParser.fromZodSchema(
        z.object(masterModelZodSchema),
      );

      //3. Create the RAG chain
      const ragChain = RunnableSequence.from([
        {
          instructions: (input: { instructions: string }) => input.instructions,
          masterModel: () => masterModel,
        },
        // A. Generate queries to find the objective data
        RunnableMap.from({
          masterModel: (input: Partial<RagPayload>) => input.masterModel,
          instructions: (input: Partial<RagPayload>) => input.instructions,
          queries: draftDataQueriesPromptTemplate
            .pipe(customLLM)
            .pipe((output: AIMessage) => output.content)
            .pipe((output: string) => {
              const cleaned = output
                .replace(/```json|```|`|\\\\n|\\n|\\/g, '')
                .trim();
              return JSON.parse(cleaned) as string[];
            }),
        }),
        // B. Find the objective data into the company's documents
        RunnableMap.from({
          masterModel: (input: Partial<RagPayload>) => input.masterModel,
          instructions: (input: Partial<RagPayload>) => input.instructions,
          queries: (input: Partial<RagPayload>) => input.queries,
          dataExtraction: (input: Partial<RagPayload>) =>
            this.handleQueries(input.queries ?? [], ''),
        }),
        // C.Generate queries to find the subjective data
        RunnableMap.from({
          masterModel: (input: Partial<RagPayload>) => input.masterModel,
          instructions: (input: Partial<RagPayload>) => input.instructions,
          dataExtraction: (input: Partial<RagPayload>) => input.dataExtraction,
          queries: draftMethodQueriesPromptTemplate
            .pipe(customLLM)
            .pipe((output: AIMessage) => output.content)
            .pipe((output: string) => {
              const cleaned = output
                .replace(/```json|```|`|\\\\n|\\n|\\/g, '')
                .trim();
              return JSON.parse(cleaned) as string[];
            }),
        }),
        // D. Find the subjective data into the company's documents
        RunnableMap.from({
          masterModel: (input: Partial<RagPayload>) => input.masterModel,
          instructions: (input: Partial<RagPayload>) => input.instructions,
          dataExtraction: (input: Partial<RagPayload>) => input.dataExtraction,
          queries: (input: Partial<RagPayload>) => input.queries,
          methodsExtraction: (input: Partial<RagPayload>) =>
            this.handleQueries(input.queries ?? [], input.dataExtraction ?? ''),
        }),
        // E. Validate the subjective data against our own selling directives
        RunnableMap.from({
          masterModel: (input: Partial<RagPayload>) => input.masterModel,
          instructions: (input: Partial<RagPayload>) => input.instructions,
          dataExtraction: (input: Partial<RagPayload>) => input.dataExtraction,
          queries: (input: Partial<RagPayload>) => input.queries,
          methodsExtraction: () =>
            vaidateMethodsPromptTemplate
              .pipe(customLLM)
              .pipe((output: AIMessage) => output.content),
        }),
        // debugPrompt,
        mergeInsideJSONPromptTemplate,
        finalLLM,
        (output: AIMessage) => output.content,
        new StringOutputParser(),
        // {
        //   output: async (message) => parser.parse(message.content),
        // },
      ]);

      // Step 5: Generate response, calling the chain, with an eventual entry query
      const response = await ragChain.invoke({
        instructions: customizationQuery,
      });

      this.logger.log(
        `Successfully generated RAG response for query: ${customizationQuery}`,
      );

      return {
        query: customizationQuery,
        response: JSON.stringify(response),
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error('Error generating RAG response:', error);
      throw error;
    }
  }

  async generateReferentialWithSSE(
    customizationQuery: string,
    sseSubject: Subject<MessageEvent>,
  ): Promise<RAGResponse> {
    try {
      // Ensure vector store is initialized
      if (!this.vectorStore) {
        await this.initializeVectorStore();
      }

      this.logger.log(`Generating referential with SSE`);

      // Send initial event
      sseSubject.next({
        data: JSON.stringify({
          type: 'start',
          message: 'Starting referential generation',
          timestamp: new Date().toISOString(),
        }),
      } as MessageEvent);

      // 1. Create LLM with custom maxTokens for this request
      const customLLM = new ChatOpenAI({
        openAIApiKey: process.env.OPENAI_API_KEY || '',
        modelName: 'gpt-4o-mini',
        temperature: 0.7,
        maxTokens: 1000,
      });

      const finalLLM = new ChatOpenAI({
        openAIApiKey: process.env.OPENAI_API_KEY || '',
        modelName: 'gpt-4o-mini',
        temperature: 0.7,
        maxTokens: 2000,
      });

      //2. Load master model from database
      const masterModel = (await this.prisma.common.findMany())[0]
        .SellingModelReference;

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const parser = StructuredOutputParser.fromZodSchema(
        z.object(masterModelZodSchema),
      );

      //3. Create the RAG chain
      const ragChain = RunnableSequence.from([
        {
          instructions: (input: { instructions: string }) => input.instructions,
          masterModel: () => masterModel,
        },
        // A. Generate queries to find the objective data
        RunnableMap.from({
          masterModel: (input: Partial<RagPayload>) => input.masterModel,
          instructions: (input: Partial<RagPayload>) => input.instructions,
          queries: draftDataQueriesPromptTemplate
            .pipe(customLLM)
            .pipe((output: AIMessage) => output.content)
            .pipe((output: string) => {
              const cleaned = output
                .replace(/```json|```|`|\\\\n|\\n|\\/g, '')
                .trim();
              return JSON.parse(cleaned) as string[];
            }),
        }),
        // B. Find the objective data into the company's documents
        RunnableMap.from({
          masterModel: (input: Partial<RagPayload>) => input.masterModel,
          instructions: (input: Partial<RagPayload>) => input.instructions,
          queries: (input: Partial<RagPayload>) => input.queries,
          dataExtraction: (input: Partial<RagPayload>) =>
            this.handleQueries(input.queries ?? [], '', sseSubject),
        }),
        // C.Generate queries to find the subjective data
        RunnableMap.from({
          masterModel: (input: Partial<RagPayload>) => input.masterModel,
          instructions: (input: Partial<RagPayload>) => input.instructions,
          dataExtraction: (input: Partial<RagPayload>) => input.dataExtraction,
          queries: draftMethodQueriesPromptTemplate
            .pipe(customLLM)
            .pipe((output: AIMessage) => output.content)
            .pipe((output: string) => {
              const cleaned = output
                .replace(/```json|```|`|\\\\n|\\n|\\/g, '')
                .trim();
              return JSON.parse(cleaned) as string[];
            }),
        }),
        // D. Find the subjective data into the company's documents
        RunnableMap.from({
          masterModel: (input: Partial<RagPayload>) => input.masterModel,
          instructions: (input: Partial<RagPayload>) => input.instructions,
          dataExtraction: (input: Partial<RagPayload>) => input.dataExtraction,
          queries: (input: Partial<RagPayload>) => input.queries,
          methodsExtraction: (input: Partial<RagPayload>) =>
            this.handleQueries(
              input.queries ?? [],
              input.dataExtraction ?? '',
              sseSubject,
            ),
        }),
        // E. Validate the subjective data against our own selling directives
        RunnableMap.from({
          masterModel: (input: Partial<RagPayload>) => input.masterModel,
          instructions: (input: Partial<RagPayload>) => input.instructions,
          dataExtraction: (input: Partial<RagPayload>) => input.dataExtraction,
          queries: (input: Partial<RagPayload>) => input.queries,
          methodsExtraction: () => {
            // Send SSE event for validation step
            sseSubject.next({
              data: JSON.stringify({
                type: 'query',
                query: 'Validating and structuring data ...',
                timestamp: new Date().toISOString(),
              }),
            } as MessageEvent);

            return vaidateMethodsPromptTemplate
              .pipe(customLLM)
              .pipe((output: AIMessage) => output.content);
          },
        }),
        // debugPrompt,
        mergeInsideJSONPromptTemplate,
        finalLLM,
        (output: AIMessage) => output.content,
        new StringOutputParser(),
        // {
        //   output: async (message) => parser.parse(message.content),
        // },
      ]);

      // Step 5: Generate response, calling the chain, with an eventual entry query
      const response = await ragChain.invoke({
        instructions: customizationQuery,
      });

      this.logger.log(
        `Successfully generated RAG response for query: ${customizationQuery}`,
      );

      return {
        query: customizationQuery,
        response: JSON.stringify(response),
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error('Error generating RAG response:', error);
      throw error;
    }
  }
}
