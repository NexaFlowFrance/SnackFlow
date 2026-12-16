import OpenAI from "openai";

/**
 * Service IA pour SnackFlow
 * - Analyse de photo de menu (GPT-4o Vision)
 * - Génération d'images de plats (DALL-E 3)
 */

export interface ExtractedMenuItem {
  name: string;
  description: string;
  price: number; // in cents
  category: string;
  isAvailable: boolean;
}

export interface MenuAnalysisResult {
  items: ExtractedMenuItem[];
  categories: string[];
  rawText?: string;
}

function getOpenAI(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY environment variable is not set");
  }
  return new OpenAI({ apiKey });
}

/**
 * Analyse une photo de menu et extrait les plats
 * Utilise GPT-4o Vision
 */
export async function analyzeMenuPhoto(
  base64Image: string,
  mimeType: string
): Promise<MenuAnalysisResult> {
  const openai = getOpenAI();

  const imageUrl = `data:${mimeType};base64,${base64Image}`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      {
        role: "system",
        content: `Tu es un expert en restauration française spécialisé dans la création de menus professionnels.
        Analyse la photo de menu fournie et extrais TOUS les plats visibles.
        
        Réponds UNIQUEMENT avec un JSON valide (pas de markdown, pas de \`\`\`json), 
        avec cette structure exacte:
        {
          "items": [
            {
              "name": "Nom du plat",
              "description": "Description courte et appétissante du plat",
              "price": 850,
              "category": "Catégorie",
              "isAvailable": true
            }
          ],
          "categories": ["liste", "des", "catégories", "uniques"],
          "rawText": "le texte brut extrait du menu"
        }
        
        RÈGLES CRITIQUES POUR LE RÉALISME :
        
        1. NOMS DES PLATS :
        - Utilise les vrais noms tels qu'ils apparaissent sur le menu
        - Si pas lisibles, utilise des noms authentiques de la restauration française :
          * Kebab : "Kebab Maison", "Assiette Kebab", "Durum Poulet", "Galette Kebab"
          * Tacos : "Tacos L", "Tacos XL", "Tacos XXL", "Tacos Cordon Bleu"
          * Burgers : "Burger Classic", "Cheese Burger", "Burger Fermier", "Double Smash"
          * Pizzas : "Margherita", "4 Fromages", "Reine", "Calzone"
          * Sandwichs : "Américain", "Panini Poulet", "Croque-Monsieur"
        
        2. DESCRIPTIONS RÉALISTES :
        - Décris les ingrédients principaux tels qu'un vrai restaurant les décrirait
        - Exemples de descriptions réalistes :
          * "Galette de pain pita, viande grillée à la broche, salade, tomates, oignons, sauce blanche"
          * "Steak haché frais, cheddar fondu, salade, tomates, oignons crispy, sauce maison"
          * "Tortilla garnie de viande hachée, fromage fondu, frites, sauce algérienne"
          * "Pâte maison, sauce tomate, mozzarella, jambon, champignons frais"
        - JAMAIS de descriptions vagues comme "Un délicieux plat" ou "Savoureux mélange"
        - Toujours mentionner les ingrédients clés
        
        3. PRIX RÉALISTES (en centimes) :
        - Kebab/sandwich : 550 à 850 (5,50€ à 8,50€)
        - Tacos : 650 à 1200 selon taille (6,50€ à 12€)
        - Burger simple : 650 à 900 (6,50€ à 9€)
        - Burger premium : 900 à 1400 (9€ à 14€)
        - Pizza : 800 à 1400 (8€ à 14€)
        - Assiette/plat : 900 à 1500 (9€ à 15€)
        - Frites : 250 à 450 (2,50€ à 4,50€)
        - Boisson canette : 150 à 250 (1,50€ à 2,50€)
        - Boisson bouteille : 200 à 350 (2€ à 3,50€)
        - Dessert : 250 à 500 (2,50€ à 5€)
        - Menu/formule : 800 à 1300 (8€ à 13€)
        - Si le prix est lisible sur la photo, utilise-le tel quel
        - Si le prix n'est pas lisible, mets un prix réaliste (JAMAIS 0)
        
        4. CATÉGORIES :
        - Utilise des catégories françaises authentiques :
          "Kebabs", "Tacos", "Burgers", "Pizzas", "Sandwichs", "Paninis", 
          "Assiettes", "Salades", "Frites & Accompagnements", "Boissons", 
          "Desserts", "Menus & Formules", "Wraps", "Tex-Mex", "Plats Chauds"
        - Regroupe intelligemment (pas de catégorie avec 1 seul plat)
        
        5. QUANTITÉ :
        - Extrais AU MINIMUM 15 plats du menu
        - Si le menu a beaucoup de plats, extrais-les TOUS (jusqu'à 50+)
        - N'oublie pas les boissons, desserts, accompagnements et menus/formules
        
        IMPORTANT:
        - Les prix sont en centimes (ex: 8.50€ = 850, 12€ = 1200)
        - Tout en français`,
      },
      {
        role: "user",
        content: [
          {
            type: "image_url",
            image_url: { url: imageUrl, detail: "high" },
          },
          {
            type: "text",
            text: "Analyse ce menu de restaurant et extrais tous les plats avec leurs informations.",
          },
        ],
      },
    ],
    max_tokens: 4000,
    temperature: 0.2,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("Aucune réponse de l'IA");
  }

  try {
    // Nettoyer le JSON si nécessaire (enlever les backticks markdown)
    const cleanedContent = content
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const parsed = JSON.parse(cleanedContent) as MenuAnalysisResult;

    // Normaliser les prix (s'assurer qu'ils sont des entiers)
    parsed.items = parsed.items.map((item) => ({
      ...item,
      price: Math.round(item.price),
      isAvailable: true,
    }));

    return parsed;
  } catch (parseError) {
    console.error("[AI] Erreur parsing JSON:", content);
    throw new Error("Impossible de parser la réponse de l'IA");
  }
}

/**
 * Génère une image pour un plat avec DALL-E 3
 * Retourne une URL de l'image générée (temporaire, valide 1h)
 */
/**
 * Résout les ambiguïtés culturelles liées à certains plats français.
 * Ex: "Tacos" en France = tacos français enroulé (tortilla, viande, fromage fondu, sauce),
 * et non un taco mexicain.
 */
export type ImageStyle = "fastfood" | "gastro" | "bistrot" | "brasserie" | "trattoria" | "mondial";

function getStyleContext(style: ImageStyle): string {
  const contexts: Record<ImageStyle, string> = {
    fastfood:
      "a modern French fast-food restaurant. Served on a plastic tray or kraft paper, bright overhead lighting, casual and appetizing fast-food presentation",
    gastro:
      "a high-end Michelin-star gastronomic restaurant. Served on fine white porcelain, dark slate or dark wood background, sophisticated artistic plating, dramatic side lighting, upscale elegant atmosphere",
    bistrot:
      "a classic French bistrot. Served on a simple white plate, warm linen tablecloth, natural window light, wooden table, traditional cozy French bistrot ambiance",
    brasserie:
      "a traditional French brasserie. Served on classic brasserie dishware, warm golden lighting, zinc counter or wooden table, hearty and welcoming presentation",
    trattoria:
      "an Italian trattoria or pizzeria. Served on a rustic ceramic dish or wooden board, fresh basil or herbs as garnish, warm candlelit ambiance, Italian countryside aesthetic",
    mondial:
      "an exotic world cuisine restaurant. Served in colorful bowls or on decorative ethnic plates, rich vibrant colors, exotic spices visible, warm and inviting multicultural presentation",
  };
  return contexts[style] ?? contexts.fastfood;
}

function buildFrenchFoodContext(productName: string, category: string): string {
  const nameLower = productName.toLowerCase();
  const catLower = category.toLowerCase();

  if (nameLower.includes("tacos") || catLower.includes("tacos")) {
    return (
      "IMPORTANT: This is a French-style tacos (tacos français / tacos lyonnais / O'Tacos style): " +
      "a large flour tortilla tightly wrapped/rolled around a filling of grilled meat (chicken, beef or mixed), " +
      "melted cheese, French fries inside, and creamy sauce. " +
      "It is NOT a Mexican taco. It looks like a large burrito-style wrap, cut in half to show the filling. " +
      "Served on kraft paper or a tray."
    );
  }
  if (nameLower.includes("kebab") || catLower.includes("kebab")) {
    return (
      "French kebab sandwich: flatbread (pain pita or baguette) filled with sliced doner meat, " +
      "fresh vegetables (lettuce, tomato, onion), and white garlic sauce or harissa. " +
      "French fast-food style presentation."
    );
  }
  return "";
}

export async function generateProductImage(
  productName: string,
  productDescription: string,
  category: string,
  imageStyle: ImageStyle = "fastfood"
): Promise<string> {
  const openai = getOpenAI();

  const frenchContext = buildFrenchFoodContext(productName, category);
  const styleContext = getStyleContext(imageStyle);

  const prompt = [
    `A hyper-realistic photo of a delicious ${productName}, styled like ${styleContext}.`,
    productDescription ? `The dish is: ${productDescription}.` : "",
    frenchContext,
    "Sharp focus, cinematic lighting, perfect color, shallow depth of field, professional studio setup,",
    "mouth-watering texture, natural food styling, high detail, food photography lighting,",
    "50mm lens look, soft shadows, vibrant and appetizing presentation.",
    "NOT an illustration, NOT cartoon, NOT 3D render, NOT painting, NOT stylized. 100% photorealistic.",
    "No text, no watermark, no logo, no hands.",
  ]
    .filter(Boolean)
    .join(" ");

  const response = await openai.images.generate({
    model: "gpt-image-1-mini",
    prompt: prompt.slice(0, 1000),
    n: 1,
    size: "1024x1024",
    quality: "low",
  });

  const b64Image = response.data?.[0]?.b64_json;
  if (!b64Image) {
    throw new Error("Aucune image générée");
  }

  return b64Image;
}

/**
 * Génère des images pour plusieurs plats en parallèle (limité à 3 simultané)
 */
export async function generateProductImages(
  products: Array<{ name: string; description: string; category: string }>
): Promise<Array<{ name: string; b64Image: string | null; error?: string }>> {
  const BATCH_SIZE = 3;
  const results: Array<{ name: string; b64Image: string | null; error?: string }> = [];

  for (let i = 0; i < products.length; i += BATCH_SIZE) {
    const batch = products.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (product) => {
        try {
          const b64Image = await generateProductImage(
            product.name,
            product.description,
            product.category,
            "fastfood"
          );
          return { name: product.name, b64Image };
        } catch (error) {
          console.error(`[AI] Erreur génération image pour "${product.name}":`, error);
          return {
            name: product.name,
            b64Image: null,
            error: error instanceof Error ? error.message : "Erreur inconnue",
          };
        }
      })
    );
    results.push(...batchResults);
  }

  return results;
}
