import { PromptTemplate } from '@langchain/core/prompts';
import { z } from 'zod';

export const masterModelZodSchema = {
  data: z.object({
    company: z.object({
      id: z.literal('company'),
      description: z.literal('Description of the company'),
      value: z.string().describe('Description of the company'),
    }),
    product: z.object({
      id: z.literal('product'),
      description: z.literal(
        'Description of the product the company is selling',
      ),
      value: z
        .string()
        .describe('Description of the product the company is selling'),
    }),
    productPrice: z.object({
      id: z.literal('productPrice'),
      description: z.literal(
        'Exhaustive description of the price of the product the company is selling, with all pricing options',
      ),
      value: z
        .string()
        .describe(
          'Exhaustive description of the price of the product the company is selling, with all pricing options',
        ),
    }),
    offers: z.object({
      id: z.literal('offers'),
      description: z.literal(
        'Exhaustive description of the all the offers available that may result in a discount on the product price',
      ),
      value: z
        .string()
        .describe(
          'Exhaustive description of the all the offers available that may result in a discount on the product price',
        ),
    }),
  }),
  methods: z.object({
    introduction: z.object({
      id: z.literal('callIntroduction'),
      description: z.literal(
        'What the seller will say at first when calling the potential clients',
      ),
      value: z
        .string()
        .describe(
          'Here the seller has to say hello, then quickly introduce the company and the product, and ask the client whether he has 5 minutes.',
        ),
    }),
    argumentation: z.object({
      id: z.literal('argumentation'),
      description: z.literal(
        'What the seller will say to give more detail about the product to the client. Comes after the introduction phase.',
      ),
      list: z.object({
        step1: z.object({
          order: z.literal(1),
          value: z
            .string()
            .describe(
              'here, the seller will give more information about the product',
            ),
        }),
        step2: z.object({
          order: z.literal(2),
          value: z
            .string()
            .describe(
              'here, the seller will give more information about the offers and discounts',
            ),
        }),
        step3: z.object({
          order: z.literal(3),
          value: z
            .string()
            .describe(
              'here, the seller will do his best to plan a next call with the client to move to next step of the sale',
            ),
        }),
      }),
    }),
    objectionsHandling: z.object({
      id: z.literal('objections'),
      description: z.literal(
        'How the seller will react to the client objections.',
      ),
      list: z.tuple([
        z.object({
          context: z
            .string()
            .describe('if the client says he is not interested'),
          answer: z
            .string()
            .describe(
              'the seller has to ask wether the client alerady uses a similar product',
            ),
        }),
        z.object({
          context: z
            .string()
            .describe('if the client says the price is too high'),
          answer: z
            .string()
            .describe(
              'the seller has to mention that there is an offer for new clients,and describe the offer',
            ),
        }),
        z.object({
          context: z
            .string()
            .describe(
              'if the client says he already uses the same product from a competitor',
            ),
          answer: z
            .string()
            .describe(
              "the seller has to indicate the stress the advantage of his product over the competitors' one",
            ),
        }),
      ]),
    }),
  }),
};

export const draftDataQueriesPromptTemplate = PromptTemplate.fromTemplate(`
       You are a helpful AI assistant that will generate questions from a master model.     

      The master model :
       {masterModel}

        Instructions :
        - Read the object 'data' from the master model
        - For every fields of this object, read the description, the eventual nested objects and their description, and generate a question for each of them.
        - Each question will reflect a portion of information that we want to know.
        - Put the question into an array, where each element is one of the questions.
      `);

export const extractDataPromptTemplate = PromptTemplate.fromTemplate(`
      You are a helpful AI assistant that extract data from a provided context.
      The data we want to extract is described inside the provided master model, as a json object.
      
      Context from documents :
       {context}

      The master model :
       {masterModel}

        Instructions :
        - Read the property 'data' from the master model, and use the description of each field to know the information we expect to retreive
        - Extract the information from the context 
        - If the context doesn't contain enough information for a given field, say so clearly
        - Write all the information inside a human readable text.
      `);

export const draftMethodQueriesPromptTemplate = PromptTemplate.fromTemplate(`
      You are a helpful AI assistant that will generate questions from a master model.     

      The master model :
       {masterModel}

        Instructions :
        - Read the object 'methods' from the master model
        - For every fields of this object, read the description, the eventual nested objects and their description, and generate a question for each of them.
        - Each question will reflect a portion of information that we want to know.
        - Put the question into an array, where each element is one of the questions.
      `);
export const extractMethodsPromptTemplate = PromptTemplate.fromTemplate(`
      You are a helpful AI assistant that answers questions from data contained inside a provided context.
      
      Context from documents :
       {context}

      Question : 
       {query}

      Instructions :
       - Answer the question based on the provided context
       - If the context doesn't contain enough information to answer the question, say so clearly
       - If multiple documents contain potentially contradictory information, prioritize the documents where the relevance is "High".
      `);

export const vaidateMethodsPromptTemplate = PromptTemplate.fromTemplate(`
      You are a helpful AI assistant that compare a selling strategy to some expected guidelines, contained in a JSON Model and in a custom directive.

      JSON model containing the guidelines :
       {masterModel}

       Custom directive containing some additional guidelines :
       {instructions}

      The selling strategy : 
       {methodsExtraction}

       The context : 
       {dataExtraction}

      Instructions :
      - For the points of the strategy that are more or less aligned with the guidelines, leave them untouched.
       - If some points of the strategy are contradictory to the guideline, update them according to the guidelines, using information from the context.
       - If some points of the strategy are expected by the guidelines but missing, try to draft them according to the guidelines, using information from the context.
       - Use the custom directive to fill some missing points of the strategy, or tweak some of them.
       - Return the final strategy as a human readable text.
      `);

export const mergeInsideJSONPromptTemplate = PromptTemplate.fromTemplate(`
      You are a helpful AI assistant that injects information from a context inside a json object, according to a reference json model.
    
      The reference json model:
      {masterModel}

      The first part of the information :
       {dataExtraction}

     The second part of the information :
       {methodsExtraction}

        Instructions :
        - What you inject always must be in french language.
        - You have to return a json object that has the exact shape of the reference model.
        - Each field of the json object will have a description of what it expects.
          Inject the relevant information inside the "value" property of the relevant field of the json object.
        - Do not create any additional field in the final json object if they were not initially present in the reference model.
        - Make sure that the JSON is valid and can be parsed.
      `);

export const debugPrompt = PromptTemplate.fromTemplate(`
      You are a helpful AI assistant that simply return, as is, some text.
      
      The text we want :
    
       {methodsExtraction}

        Instructions :
        - Simple return the text.
      `);
