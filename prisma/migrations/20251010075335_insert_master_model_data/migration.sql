-- Insert MasterModel.json data into common table
INSERT INTO "public"."common" ("SellingModelReference", "createdAt", "updatedAt") 
VALUES (
  '{
    "data": {
      "company": {
        "id": "company",
        "description": "Description of the company",
        "value": ""
      },
      "product": {
        "id": "product",
        "description": "Description of the product the company is selling",
        "value": ""
      },
      "productPrice": {
        "id": "productPrice",
        "description": "Exhaustive description of the price of the product the company is selling, with all pricing options",
        "value": ""
      },
      "offers": {
        "id": "offers",
        "description": "Exhaustive description of the all the offers available that may result in a discount on the product price",
        "value": ""
      }
    },
    "methods": {
      "introduction": {
        "id": "callIntroduction",
        "description": "What the seller will say at first when calling the potential clients",
        "value": "Here the seller has to say hello, then quickly introduce the company and the product, and ask the client whether he has 5 minutes."
      },
      "argumentation": {
        "id": "argumentation",
        "description": "What the seller will say to give more detail about the product to the client. Comes after the introduction phase.",
        "list": {
          "step1": {
            "order": 1,
            "value": "here, the seller will give more information about the product"
          },
          "step2": {
            "order": 2,
            "value": "here, the seller will give more information about the offers and discounts"
          },
          "step3": {
            "order": 3,
            "value": "here, the seller will do his best to plan a next call with the client to move to next step of the sale"
          }
        }
      },
      "objectionsHandling": {
        "id": "objections",
        "description": "How the seller will react to the client objections.",
        "list": [
          {
            "context": "if the client says he is not interested",
            "value": "the seller has to ask wether the client alerady uses a similar product"
          },
          {
            "context": "if the client says the price is too high",
            "value": "the seller has to mention that there is an offer for new clients,and describe the offer"
          },
          {
            "context": "if the client says he already uses the same product from a competitor",
            "value": "the seller has to indicate the advantage of his product over the competitors one"
          }
        ]
      }
    }
  }'::jsonb,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);