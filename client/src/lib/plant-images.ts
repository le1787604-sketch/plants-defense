/**
 * High-definition PvZ Fandom / Wiki Plant Image Resolver
 * Maps Vietnamese, English, and Chinese plant names to clean, HD PvZ Fandom Wiki images.
 */

export interface ParsedRecipe {
  ingredient1: { name: string; imageUrl: string };
  ingredient2: { name: string; imageUrl: string };
}

const PLANT_IMAGE_MAP: Record<string, string> = {
  // Chomper
  "chomper": "https://static.wikia.nocookie.net/plantsvszombies/images/7/73/Chomper1.png",
  "đại miệng hoa": "https://static.wikia.nocookie.net/plantsvszombies/images/7/73/Chomper1.png",
  "大嘴花": "https://static.wikia.nocookie.net/plantsvszombies/images/7/73/Chomper1.png",
  "cây ăn thịt": "https://static.wikia.nocookie.net/plantsvszombies/images/7/73/Chomper1.png",
  "hoa ăn thịt": "https://static.wikia.nocookie.net/plantsvszombies/images/7/73/Chomper1.png",

  // Scaredy-shroom
  "scaredy-shroom": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a2/Scaredy-shroom.png",
  "scaredy shroom": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a2/Scaredy-shroom.png",
  "đảm tiểu nấm": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a2/Scaredy-shroom.png",
  "胆小菇": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a2/Scaredy-shroom.png",
  "nấm nhút nhát": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a2/Scaredy-shroom.png",
  "nấm sợ hãi": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a2/Scaredy-shroom.png",

  // Puff-shroom
  "puff-shroom": "https://static.wikia.nocookie.net/plantsvszombies/images/f/f6/Puff-shroom.png",
  "puff shroom": "https://static.wikia.nocookie.net/plantsvszombies/images/f/f6/Puff-shroom.png",
  "nấm phun": "https://static.wikia.nocookie.net/plantsvszombies/images/f/f6/Puff-shroom.png",
  "nấm phun nhỏ": "https://static.wikia.nocookie.net/plantsvszombies/images/f/f6/Puff-shroom.png",
  "小喷菇": "https://static.wikia.nocookie.net/plantsvszombies/images/f/f6/Puff-shroom.png",

  // Marigold
  "marigold": "https://static.wikia.nocookie.net/plantsvszombies/images/d/d4/HD_Marigold.png",
  "hoa kim tiền": "https://static.wikia.nocookie.net/plantsvszombies/images/d/d4/HD_Marigold.png",
  "金盏花": "https://static.wikia.nocookie.net/plantsvszombies/images/d/d4/HD_Marigold.png",
  "咲花": "https://static.wikia.nocookie.net/plantsvszombies/images/d/d4/HD_Marigold.png",

  // Sunflower
  "sunflower": "https://static.wikia.nocookie.net/plantsvszombies/images/1/1a/HD_Sunflower.png",
  "hoa hướng dương": "https://static.wikia.nocookie.net/plantsvszombies/images/1/1a/HD_Sunflower.png",
  "向日葵": "https://static.wikia.nocookie.net/plantsvszombies/images/1/1a/HD_Sunflower.png",

  // Peashooter
  "peashooter": "https://static.wikia.nocookie.net/plantsvszombies/images/5/5b/Peashooter1.png",
  "bắn đậu": "https://static.wikia.nocookie.net/plantsvszombies/images/5/5b/Peashooter1.png",
  "đậu bắn": "https://static.wikia.nocookie.net/plantsvszombies/images/5/5b/Peashooter1.png",
  "豌豆射手": "https://static.wikia.nocookie.net/plantsvszombies/images/5/5b/Peashooter1.png",

  // Wall-nut
  "wall-nut": "https://static.wikia.nocookie.net/plantsvszombies/images/8/87/Wall-nut.png",
  "wall nut": "https://static.wikia.nocookie.net/plantsvszombies/images/8/87/Wall-nut.png",
  "quả óc chó": "https://static.wikia.nocookie.net/plantsvszombies/images/8/87/Wall-nut.png",
  "hạt đậu nanh": "https://static.wikia.nocookie.net/plantsvszombies/images/8/87/Wall-nut.png",
  "坚果": "https://static.wikia.nocookie.net/plantsvszombies/images/8/87/Wall-nut.png",

  // Tall-nut
  "tall-nut": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a8/Tall-nut.png",
  "高坚果": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a8/Tall-nut.png",

  // Potato Mine
  "potato mine": "https://static.wikia.nocookie.net/plantsvszombies/images/9/91/HD_Potato_Mine.png",
  "mìn khoai tây": "https://static.wikia.nocookie.net/plantsvszombies/images/9/91/HD_Potato_Mine.png",
  "土豆地雷": "https://static.wikia.nocookie.net/plantsvszombies/images/9/91/HD_Potato_Mine.png",

  // Cherry Bomb
  "cherry bomb": "https://static.wikia.nocookie.net/plantsvszombies/images/c/c5/Cherry_Bomb.png",
  "quả oanh tạc cherry": "https://static.wikia.nocookie.net/plantsvszombies/images/c/c5/Cherry_Bomb.png",
  "樱桃炸弹": "https://static.wikia.nocookie.net/plantsvszombies/images/c/c5/Cherry_Bomb.png",

  // Jalapeno
  "jalapeno": "https://static.wikia.nocookie.net/plantsvszombies/images/3/30/Jalapeno.png",
  "ớt lửa": "https://static.wikia.nocookie.net/plantsvszombies/images/3/30/Jalapeno.png",
  "火爆辣椒": "https://static.wikia.nocookie.net/plantsvszombies/images/3/30/Jalapeno.png",

  // Snow Pea
  "snow pea": "https://static.wikia.nocookie.net/plantsvszombies/images/3/37/Snow_Pea.png",
  "đậu băng": "https://static.wikia.nocookie.net/plantsvszombies/images/3/37/Snow_Pea.png",
  "寒冰射手": "https://static.wikia.nocookie.net/plantsvszombies/images/3/37/Snow_Pea.png",

  // Repeater
  "repeater": "https://static.wikia.nocookie.net/plantsvszombies/images/8/8b/Repeater.png",
  "双发射手": "https://static.wikia.nocookie.net/plantsvszombies/images/8/8b/Repeater.png",

  // Gatling Pea
  "gatling pea": "https://static.wikia.nocookie.net/plantsvszombies/images/f/f3/Gatling_Pea.png",
  "加特林豌豆": "https://static.wikia.nocookie.net/plantsvszombies/images/f/f3/Gatling_Pea.png",
  "狙击射手": "https://static.wikia.nocookie.net/plantsvszombies/images/f/f3/Gatling_Pea.png",

  // Fume-shroom
  "fume-shroom": "https://static.wikia.nocookie.net/plantsvszombies/images/6/69/Fume-shroom.png",
  "大喷菇": "https://static.wikia.nocookie.net/plantsvszombies/images/6/69/Fume-shroom.png",

  // Hypno-shroom
  "hypno-shroom": "https://static.wikia.nocookie.net/plantsvszombies/images/2/23/Hypno-shroom.png",
  "魅惑菇": "https://static.wikia.nocookie.net/plantsvszombies/images/2/23/Hypno-shroom.png",

  // Ice-shroom
  "ice-shroom": "https://static.wikia.nocookie.net/plantsvszombies/images/4/41/Ice-shroom.png",
  "寒冰菇": "https://static.wikia.nocookie.net/plantsvszombies/images/4/41/Ice-shroom.png",

  // Doom-shroom
  "doom-shroom": "https://static.wikia.nocookie.net/plantsvszombies/images/8/81/Doom-shroom.png",
  "nấm hủy diệt": "https://static.wikia.nocookie.net/plantsvszombies/images/8/81/Doom-shroom.png",
  "毁灭菇": "https://static.wikia.nocookie.net/plantsvszombies/images/8/81/Doom-shroom.png",

  // Squash
  "squash": "https://static.wikia.nocookie.net/plantsvszombies/images/4/4b/Squash.png",
  "bí sáp": "https://static.wikia.nocookie.net/plantsvszombies/images/4/4b/Squash.png",
  "窝瓜": "https://static.wikia.nocookie.net/plantsvszombies/images/4/4b/Squash.png",

  // Torchwood
  "torchwood": "https://static.wikia.nocookie.net/plantsvszombies/images/d/d4/Torchwood.png",
  "gốc cây lửa": "https://static.wikia.nocookie.net/plantsvszombies/images/d/d4/Torchwood.png",
  "火炬树桩": "https://static.wikia.nocookie.net/plantsvszombies/images/d/d4/Torchwood.png",

  // Pumpkin
  "pumpkin": "https://static.wikia.nocookie.net/plantsvszombies/images/2/23/Pumpkin.png",
  "bí ngô": "https://static.wikia.nocookie.net/plantsvszombies/images/2/23/Pumpkin.png",
  "南瓜头": "https://static.wikia.nocookie.net/plantsvszombies/images/2/23/Pumpkin.png",

  // Magnet-shroom
  "magnet-shroom": "https://static.wikia.nocookie.net/plantsvszombies/images/1/14/Magnet-shroom.png",
  "磁力菇": "https://static.wikia.nocookie.net/plantsvszombies/images/1/14/Magnet-shroom.png",

  // Garlic
  "garlic": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a5/Garlic.png",
  "tỏi": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a5/Garlic.png",
  "大蒜": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a5/Garlic.png",

  // Spikeweed
  "spikeweed": "https://static.wikia.nocookie.net/plantsvszombies/images/0/07/Spikeweed.png",
  "地刺": "https://static.wikia.nocookie.net/plantsvszombies/images/0/07/Spikeweed.png",

  // Spikerock
  "spikerock": "https://static.wikia.nocookie.net/plantsvszombies/images/d/df/Spikerock.png",
  "地刺王": "https://static.wikia.nocookie.net/plantsvszombies/images/d/df/Spikerock.png",

  // Melon-pult
  "melon-pult": "https://static.wikia.nocookie.net/plantsvszombies/images/d/d8/Melon-pult.png",
  "西瓜投手": "https://static.wikia.nocookie.net/plantsvszombies/images/d/d8/Melon-pult.png",

  // Winter Melon
  "winter melon": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a2/Winter_Melon.png",
  "冰瓜": "https://static.wikia.nocookie.net/plantsvszombies/images/a/a2/Winter_Melon.png",
};

/**
 * Gets a clean HD image URL for a plant name.
 */
export function getPlantIngredientImage(name?: string | null, allFusions?: any[]): string {
  if (!name || typeof name !== "string") {
    return "https://placehold.co/200x200/1e293b/ffffff?text=Plant";
  }

  const cleanName = name.trim().toLowerCase();
  if (!cleanName) {
    return "https://placehold.co/200x200/1e293b/ffffff?text=Plant";
  }
  
  // 1. Check if matches existing fusion in DB
  if (allFusions && Array.isArray(allFusions)) {
    try {
      const matched = allFusions.find(f => f && typeof f.name === "string" && f.name.trim().toLowerCase() === cleanName);
      if (matched && matched.imageUrl) {
        return matched.imageUrl;
      }
    } catch {}
  }

  // 2. Check static dictionary
  if (PLANT_IMAGE_MAP[cleanName]) {
    return proxyFandomImage(PLANT_IMAGE_MAP[cleanName]);
  }

  // Partial match in dictionary
  for (const [key, url] of Object.entries(PLANT_IMAGE_MAP)) {
    if (cleanName.includes(key) || key.includes(cleanName)) {
      return proxyFandomImage(url);
    }
  }

  // 3. Fallback placeholder
  return `https://placehold.co/200x200/1e293b/ffffff?text=${encodeURIComponent(name.trim())}`;
}

// Removed stripRecipeImages as it's no longer needed

/** Wrap Fandom/Wikia image URLs through our server proxy to bypass hotlink protection */
function proxyFandomImage(url: string): string {
  if (!url) return url;
  if (url.includes("wikia.nocookie.net") || url.includes("fandom.com")) {
    return `/api/img-proxy?url=${encodeURIComponent(url)}`;
  }
  return url;
}

/**
 * Parses a raw recipe string.
 * Priority: DB images > PLANT_IMAGE_MAP > placeholder
 */
export function parseRecipe(fusion?: any, allFusions?: any[]): ParsedRecipe | null {
  if (!fusion || !fusion.recipe || typeof fusion.recipe !== "string") return null;

  try {
    const cleanRecipe = fusion.recipe.trim();
    const embeddedImg1 = fusion.ingredient1Image ? proxyFandomImage(fusion.ingredient1Image) : null;
    const embeddedImg2 = fusion.ingredient2Image ? proxyFandomImage(fusion.ingredient2Image) : null;

    // Split by +, &, /, 加, 和, cộng, và
    const parts = cleanRecipe.split(/\s*[\+\&\/]|加|和|cộng|và\s*/i).map(p => p.trim()).filter(Boolean);
    if (parts.length < 2) return null;

    const ing1Name = parts[0];
    const ing2Name = parts[1];

    if (!ing1Name || !ing2Name) return null;

    return {
      ingredient1: {
        name: ing1Name,
        imageUrl: embeddedImg1 || getPlantIngredientImage(ing1Name, allFusions),
      },
      ingredient2: {
        name: ing2Name,
        imageUrl: embeddedImg2 || getPlantIngredientImage(ing2Name, allFusions),
      },
    };
  } catch (err) {
    return null;
  }
}
