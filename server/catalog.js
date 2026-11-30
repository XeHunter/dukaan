// Seed catalog for the demo shop. All data is synthetic.
//
// unit:    how the item is sold and priced: "kg" (loose), "packet", "piece", "bottle"
// price:   rupees per unit
// packKg / packL: size of one packet/bottle, so "1 kilo namak" can map to 1 packet
// boxQty:  how many units come in one peti/box (used for restock orders)
// lowAt:   show a low-stock warning at or below this level
// aliases: Latin (Hinglish) and Devanagari names, because Chrome's hi-IN
//          speech recognition usually returns Devanagari text.

export const SUPPLIERS = {
  fmcg: { name: 'Gupta FMCG Distributors', short: 'FMCG' },
  dairy: { name: 'Shree Dairy Agency', short: 'Dairy' },
  mandi: { name: 'Mandi Wholesale (grains & vegetables)', short: 'Mandi' },
};

// Each product is shown as a monogram tile (e.g. "TN" for Tata Namak), coloured by category.
export const TONES = { fmcg: 'packaged', dairy: 'dairy', mandi: 'loose' };

export function initials(name) {
  // Skip size tokens like "1kg" or "250g" so "Tata Namak 1kg" becomes "TN".
  const words = String(name).split(/[\s\-_/.,()]+/).filter((w) => w && !/^\d/.test(w));
  if (!words.length) return '#';
  if (words.length === 1) {
    const chars = Array.from(words[0]);
    return chars[0].toUpperCase() + (chars[1] || '').toLowerCase();
  }
  return (Array.from(words[0])[0] + Array.from(words[1])[0]).toUpperCase();
}

export const markOf = (p) => ({ text: initials(p.name), tone: TONES[p.supplier] || (p.unit === 'kg' ? 'loose' : 'packaged') });

export const SEED_PRODUCTS = [
  { id: 'namak', name: 'Tata Namak 1kg', hindi: 'नमक', unit: 'packet', packKg: 1, price: 28, stock: 40, lowAt: 8, boxQty: 25, supplier: 'fmcg',
    aliases: ['namak', 'tata namak', 'salt', 'नमक', 'टाटा नमक', 'नामक'] },
  { id: 'parleg', name: 'Parle-G', hindi: 'पारले-जी', unit: 'packet', price: 10, stock: 50, lowAt: 10, boxQty: 48, supplier: 'fmcg',
    aliases: ['parle g', 'parleg', 'parle ji', 'parle', 'parlay g', 'biscuit', 'biscuits', 'biskut', 'पारले जी', 'पार्ले जी', 'पारले', 'पार्ले', 'बिस्कुट', 'बिस्किट', 'पारलेजी'] },
  { id: 'goodday', name: 'Good Day', hindi: 'गुड डे', unit: 'packet', price: 30, stock: 24, lowAt: 5, boxQty: 24, supplier: 'fmcg',
    aliases: ['good day', 'goodday', 'गुड डे', 'गुडडे'] },
  { id: 'maggi', name: 'Maggi', hindi: 'मैगी', unit: 'packet', price: 14, stock: 30, lowAt: 8, boxQty: 48, supplier: 'fmcg',
    aliases: ['maggi', 'maggie', 'magi', 'noodles', 'मैगी', 'मैगि', 'मेगी', 'नूडल्स'] },
  { id: 'chips', name: "Lay's Chips", hindi: 'चिप्स', unit: 'packet', price: 20, stock: 30, lowAt: 6, boxQty: 30, supplier: 'fmcg',
    aliases: ['chips', 'lays', 'kurkure', 'चिप्स', 'लेज़', 'लेज', 'कुरकुरे'] },
  { id: 'chai', name: 'Tata Tea 250g', hindi: 'चाय पत्ती', unit: 'packet', packKg: 0.25, price: 140, stock: 15, lowAt: 4, boxQty: 20, supplier: 'fmcg',
    aliases: ['chai patti', 'chaipatti', 'chai', 'tea', 'tata tea', 'चाय पत्ती', 'चायपत्ती', 'चाय', 'चाय की पत्ती'] },
  { id: 'colddrink', name: 'Thums Up 750ml', hindi: 'कोल्ड ड्रिंक', unit: 'bottle', packL: 0.75, price: 40, stock: 20, lowAt: 5, boxQty: 24, supplier: 'fmcg',
    aliases: ['cold drink', 'colddrink', 'thums up', 'thumbs up', 'coke', 'coca cola', 'pepsi', 'कोल्ड ड्रिंक', 'थम्स अप', 'थम्सअप', 'कोक', 'पेप्सी'] },
  { id: 'sabun', name: 'Lifebuoy Sabun', hindi: 'साबुन', unit: 'piece', price: 35, stock: 24, lowAt: 6, boxQty: 48, supplier: 'fmcg',
    aliases: ['sabun', 'saabun', 'soap', 'lifebuoy', 'साबुन', 'लाइफबॉय'] },
  { id: 'surf', name: 'Surf Excel 1kg', hindi: 'सर्फ', unit: 'packet', packKg: 1, price: 130, stock: 10, lowAt: 3, boxQty: 12, supplier: 'fmcg',
    aliases: ['surf excel', 'surf', 'detergent', 'washing powder', 'सर्फ एक्सेल', 'सर्फ', 'डिटर्जेंट'] },
  { id: 'colgate', name: 'Colgate', hindi: 'कोलगेट', unit: 'piece', price: 55, stock: 18, lowAt: 4, boxQty: 24, supplier: 'fmcg',
    aliases: ['colgate', 'toothpaste', 'manjan', 'कोलगेट', 'टूथपेस्ट', 'मंजन'] },
  { id: 'tel', name: 'Fortune Tel 1L', hindi: 'तेल', unit: 'bottle', packL: 1, price: 160, stock: 15, lowAt: 4, boxQty: 12, supplier: 'fmcg',
    aliases: ['tel', 'oil', 'fortune', 'sarso tel', 'तेल', 'सरसों तेल', 'फॉर्च्यून'] },
  { id: 'doodh', name: 'Amul Doodh 500ml', hindi: 'दूध', unit: 'packet', packL: 0.5, price: 33, stock: 30, lowAt: 8, boxQty: 24, supplier: 'dairy',
    aliases: ['doodh', 'dudh', 'milk', 'amul', 'दूध', 'अमूल', 'दुध'] },
  { id: 'bread', name: 'Bread', hindi: 'ब्रेड', unit: 'packet', price: 40, stock: 12, lowAt: 3, boxQty: 12, supplier: 'dairy',
    aliases: ['bread', 'double roti','ब्रेड', 'डबल रोटी'] },
  { id: 'ande', name: 'Ande', hindi: 'अंडे', unit: 'piece', price: 7, stock: 60, lowAt: 12, boxQty: 30, supplier: 'dairy',
    aliases: ['ande', 'anda', 'egg', 'eggs', 'अंडे', 'अंडा', 'अण्डे'] },
  { id: 'cheeni', name: 'Cheeni', hindi: 'चीनी', unit: 'kg', price: 45, stock: 25, lowAt: 5, boxQty: 50, supplier: 'mandi',
    aliases: ['cheeni', 'chini', 'shakkar', 'sugar', 'चीनी', 'शक्कर', 'चिनी'] },
  { id: 'chawal', name: 'Chawal', hindi: 'चावल', unit: 'kg', price: 60, stock: 40, lowAt: 8, boxQty: 25, supplier: 'mandi',
    aliases: ['chawal', 'chaawal', 'rice', 'चावल'] },
  { id: 'atta', name: 'Atta', hindi: 'आटा', unit: 'kg', price: 40, stock: 50, lowAt: 10, boxQty: 10, supplier: 'mandi',
    aliases: ['atta', 'aata', 'flour', 'आटा', 'आटे'] },
  { id: 'dal', name: 'Toor Dal', hindi: 'दाल', unit: 'kg', price: 140, stock: 20, lowAt: 4, boxQty: 25, supplier: 'mandi',
    aliases: ['dal', 'daal', 'toor dal', 'arhar dal', 'दाल', 'तूर दाल', 'अरहर दाल'] },
  { id: 'aloo', name: 'Aloo', hindi: 'आलू', unit: 'kg', price: 30, stock: 30, lowAt: 6, boxQty: 50, supplier: 'mandi',
    aliases: ['aloo', 'alu', 'potato', 'potatoes', 'आलू', 'आलु'] },
  { id: 'pyaaz', name: 'Pyaaz', hindi: 'प्याज़', unit: 'kg', price: 40, stock: 30, lowAt: 6, boxQty: 50, supplier: 'mandi',
    aliases: ['pyaaz', 'pyaz', 'pyaj', 'kanda', 'onion', 'onions', 'प्याज़', 'प्याज', 'कांदा'] },
  { id: 'tamatar', name: 'Tamatar', hindi: 'टमाटर', unit: 'kg', price: 35, stock: 20, lowAt: 5, boxQty: 25, supplier: 'mandi',
    aliases: ['tamatar', 'tamater', 'tomato', 'tomatoes', 'टमाटर'] },
  { id: 'dhaniya', name: 'Dhaniya', hindi: 'धनिया', unit: 'kg', price: 100, stock: 3, lowAt: 1, boxQty: 5, supplier: 'mandi',
    aliases: ['dhaniya', 'dhania', 'coriander', 'धनिया', 'धनिया पत्ती'] },
];
