
const key = process.env.CATEGORIES_API_KEY;
if (!key) throw new Error('Set CATEGORIES_API_KEY');
const host = process.env.CATEGORIES_API_HOST || 'allsportsapi2.p.rapidapi.com';

async function getCategories() {
    const url = `https://${host}/api/sport/basketball/categories`;
    const res = await fetch(url, {
        headers: { 'X-RapidAPI-Key': key, 'X-RapidAPI-Host': host }
    });
    const data = await res.json();
    console.log(JSON.stringify(data, null, 2));
}

getCategories();
