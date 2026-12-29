import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const CACHE_FILE = path.join(os.homedir(), ".github-activity-cache.json");
const MAX_ENTRIES = 25;

function normalizeKey(username){
    return username.trim().toLowerCase();
}
async function readCacheFile(){
    try {
    const raw = await fs.readFile(CACHE_FILE, "utf8");
    const parsed = JSON.parse(raw);

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
    return {};
        
    } catch (err) {
        return {}; //missing file or inavlid json 
        
    }
}

async function writeCacheFile(cacheData){
    try{
        const entries = Object.entries(cacheData)

        if (entries.length > MAX_ENTRIES) {
            entries.sort((a, b) => (b[1].fetchedAt || 0) - (a[1].fetchedAt || 0));
      cacheData = Object.fromEntries(entries.slice(0, MAX_ENTRIES));
    }

    await fs.writeFile(CACHE_FILE,JSON.stringify(cacheData,null,2),"utf-8");

    }catch(error){
    console.error("Error writing to cache:",error.message);  
    }
}



export async function getCachedEntry(username){
    const cache = await readCacheFile();
   const entry =   cache[normalizeKey(username)];

   if (!entry || !Array.isArray(entry.events)) {
    return null;
  }

  return entry;


}

export async function saveCachedEntry(username,{etag,events}){
    const cache = await readCacheFile();
    cache[normalizeKey(username)] = {
    etag: etag || null,
    events,
    fetchedAt: Date.now(),
  };
  await writeCacheFile(cache);
    
}
export function getCacheFilePath() {
  return CACHE_FILE;
}
