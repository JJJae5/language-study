// 일본어 소리 내기: 브라우저의 일본어 음성을 먼저 쓰고, 없으면 Claude 음성(tts)으로.
let jaVoice = null, tts = null;

function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  jaVoice = vs.find(v => /^ja(-|_|$)/i.test(v.lang)) || null;
}
try {
  pickVoice();
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = pickVoice;
} catch {}

if (window.claude && window.claude.use) {
  window.claude.use('tts').then(t => { tts = t; }).catch(() => {});
}

export const canSpeak = () => !!jaVoice || !!tts;

export async function speak(text) {
  if (jaVoice) {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = jaVoice; u.lang = jaVoice.lang; u.rate = 0.8;
      speechSynthesis.speak(u);
      return true;
    } catch {}
  }
  if (tts) {
    try { await tts.speak(text, { language: 'ja', rate: 0.8 }); return true; } catch { return false; }
  }
  return false;
}
