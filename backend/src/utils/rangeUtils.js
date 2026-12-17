/* Ported 1:1 from includes/functions.php */

function referenceRangeForGender(range, gender) {
  range = String(range ?? '').trim();
  if (range === '') return range;
  const g = String(gender ?? '').trim().toLowerCase();
  const wanted = ['female', 'f', 'woman', 'women'].includes(g) ? 'female'
    : (['male', 'm', 'man', 'men'].includes(g) ? 'male' : '');
  if (!wanted) return range;

  const label = '(Male|Men|Female|Women)';
  const sep = '[;|,\\/\\r\\n]+';
  const re = new RegExp('(?:^|' + sep + ')\\s*' + label + '\\s*:?\\s*(.*?)(?=' + sep + '\\s*(?:' + label + ')\\s*:?|$)', 'gi');
  for (const m of range.matchAll(re)) {
    const lab = m[1].toLowerCase();
    const isFemale = lab === 'female' || lab === 'women';
    if ((wanted === 'female' && isFemale) || (wanted === 'male' && !isFemale)) return m[2].trim();
  }
  let m = range.match(/\b(Male|Men)\s*:?\s*(.*?)\s*\/\s*(Female|Women)\s*:?\s*(.*)$/i);
  if (m) return (wanted === 'male' ? m[2] : m[4]).trim();
  m = range.match(/\b(Female|Women)\s*:?\s*(.*?)\s*\/\s*(Male|Men)\s*:?\s*(.*)$/i);
  if (m) return (wanted === 'female' ? m[2] : m[4]).trim();
  return range;
}

function isResultOutOfReferenceRange(result, range) {
  result = String(result ?? '').trim();
  range = String(range ?? '').trim();
  if (result === '' || range === '') return false;

  const nRange = range.replace(/,/g, '').replace(/[−–—]/g, '-');
  const nResult = result.replace(/,/g, '');

  // titre style  < 1:80
  let rt = nRange.match(/^\s*(<=|>=|<|>|≤|≥)?\s*1\s*:\s*(\d+)\s*$/);
  let vt = nResult.match(/^\s*1\s*:\s*(\d+)\s*$/);
  if (rt && vt) {
    const op = rt[1] || ''; const limit = +rt[2]; const value = +vt[1];
    switch (op) {
      case '<': case '<=': case '≤': return value > limit;
      case '>': return value <= limit;
      case '>=': case '≥': return value < limit;
      default: return value !== limit;
    }
  }
  // numeric interval  3.5 - 5.5
  let m = nRange.match(/^\s*([+-]?\d+(?:\.\d+)?)\s*(?:-|\bto\b)\s*([+-]?\d+(?:\.\d+)?)\s*$/i);
  if (m) {
    const vm = nResult.match(/[-+]?\d+(?:\.\d+)?/);
    if (vm) { const v = parseFloat(vm[0]); const lo = parseFloat(m[1]); const hi = parseFloat(m[2]); return v < Math.min(lo, hi) || v > Math.max(lo, hi); }
    return false;
  }
  // one-sided  < 5
  m = nRange.match(/^\s*(<=|>=|<|>|≤|≥)\s*([+-]?\d+(?:\.\d+)?)\s*$/);
  const vm2 = nResult.match(/[-+]?\d+(?:\.\d+)?/);
  if (m && vm2) {
    const v = parseFloat(vm2[0]); const lim = parseFloat(m[2]);
    switch (m[1]) {
      case '<': return v >= lim;
      case '<=': case '≤': return v > lim;
      case '>': return v <= lim;
      case '>=': case '≥': return v < lim;
    }
  }
  // qualitative
  if (/\d/.test(range)) return false;
  if (/[\/|,;]|\bor\b/i.test(range)) return false;
  const cr = range.toLowerCase().replace(/\s+/g, ' ').trim();
  const cv = result.toLowerCase().replace(/\s+/g, ' ').trim();
  if (cr !== '' && /^[a-z ]+$/i.test(range) && /^[a-z ]+$/i.test(result)) return cr !== cv;
  return false;
}

module.exports = { referenceRangeForGender, isResultOutOfReferenceRange };
