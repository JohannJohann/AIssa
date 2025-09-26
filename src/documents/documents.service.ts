import { Injectable, Logger } from '@nestjs/common';
import { OpenAIEmbeddings } from '@langchain/openai';
import { PineconeStore } from '@langchain/pinecone';
import { Pinecone } from '@pinecone-database/pinecone';
import pdfParse from 'pdf-parse';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { Document } from '@langchain/core/documents';
import { writeFileSync, unlinkSync, createReadStream } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

export interface ProcessedDocument {
  filename: string;
  status: 'success' | 'failed';
  chunksProcessed?: number;
  textLength?: number;
  error?: string;
}

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);
  private pinecone: Pinecone;
  private vectorStore: PineconeStore;
  private embeddings: OpenAIEmbeddings;
  private textSplitter: RecursiveCharacterTextSplitter;
  private openaiClient: any;

  constructor() {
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

    // Initialize OpenAI client for transcription
    this.initializeOpenAIClient();

    // Initialize text splitter
    this.textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200,
    });

    // Initialize Pinecone vector store
    this.initializeVectorStore();
  }

  private async initializeOpenAIClient() {
    // Use dynamic import to get OpenAI client from @langchain/openai
    const { OpenAI } = await import('openai');
    this.openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY || '',
    });
  }

  private async transcribeAudio(file: Express.Multer.File): Promise<string> {
    try {
      // Ensure OpenAI client is initialized
      if (!this.openaiClient) {
        await this.initializeOpenAIClient();
      }

      // Create a temporary file for the audio
      const tempFileName = `${Date.now()}-${file.originalname}`;
      const tempFilePath = join(tmpdir(), tempFileName);

      // Write buffer to temporary file
      writeFileSync(tempFilePath, file.buffer);

      this.logger.log(`Transcribing audio file: ${file.originalname}`);

      // Use OpenAI Whisper API for transcription
      const transcription = await this.openaiClient.audio.transcriptions.create(
        {
          file: createReadStream(tempFilePath),
          model: 'gpt-4o-mini-transcribe',
          language: 'fr',
        },
      );

      // Clean up temporary file
      unlinkSync(tempFilePath);

      this.logger.log(`Successfully transcribed ${file.originalname}`);
      return transcription.text as string;
    } catch (error) {
      this.logger.error(
        `Error transcribing audio ${file.originalname}:`,
        error,
      );
      throw new Error(`Failed to transcribe audio: ${error.message}`);
    }
  }

  private async initializeVectorStore() {
    const indexName = process.env.PINECONE_INDEX_NAME || 'documents';
    const pineconeIndex = this.pinecone.index(indexName);

    this.vectorStore = await PineconeStore.fromExistingIndex(this.embeddings, {
      pineconeIndex,
    });
  }

  async processDocuments(
    files: Express.Multer.File[],
    relevance?: string,
  ): Promise<ProcessedDocument[]> {
    const results: ProcessedDocument[] = [];
    for (const file of files) {
      try {
        this.logger.log(`Processing document: ${file.originalname}`);

        let text: string;

        // Check if it's a PDF or audio file
        if (file.mimetype === 'application/pdf') {
          // Parse PDF
          const pdfData = await pdfParse(file.buffer);
          text = pdfData.text;
        } else if (file.mimetype.startsWith('audio/')) {
          // Transcribe audio file
          text = await this.transcribeAudio(file);
        } else {
          results.push({
            filename: file.originalname,
            status: 'failed',
            error: 'Unsupported file type',
          });
          continue;
        }

        if (!text || text.trim().length === 0) {
          this.logger.warn(`No text extracted from ${file.originalname}`);
          results.push({
            filename: file.originalname,
            status: 'failed',
            error: 'No text content found in file',
          });
          continue;
        }

        // Split text into chunks
        const chunks = await this.textSplitter.splitText(text);
        this.logger.log(`Split document into ${chunks.length} chunks`);

        // Create Document objects for LangChain
        const documents = chunks.map(
          (chunk, index) =>
            new Document({
              pageContent: chunk,
              metadata: {
                filename: file.originalname,
                chunkIndex: index,
                totalChunks: chunks.length,
                uploadedAt: new Date().toISOString(),
                company: 'plop',
                fileType: file.mimetype.startsWith('audio/') ? 'audio' : 'pdf',
                ...(relevance && { relevance }),
              },
            }),
        );

        // Ensure vector store is initialized
        if (!this.vectorStore) {
          await this.initializeVectorStore();
        }

        // Store in Pinecone using LangChain
        await this.vectorStore.addDocuments(documents);
        this.logger.log(
          `Stored ${documents.length} documents in Pinecone via LangChain for ${file.originalname}`,
        );

        results.push({
          filename: file.originalname,
          status: 'success',
          chunksProcessed: chunks.length,
          textLength: text.length,
        });
      } catch (error) {
        this.logger.error(`Error processing ${file.originalname}:`, error);
        results.push({
          filename: file.originalname,
          status: 'failed',
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return results;
  }
}
