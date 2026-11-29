// Live captions while the user talks, using the browser's own speech recognition
// (Chrome on Android). Display only: the accurate transcript comes from Sarvam.

export function startCaptions(language, onText) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return () => {};
  const rec = new Recognition();
  rec.lang = language || 'en-IN';
  rec.interimResults = true;
  rec.continuous = true;
  rec.onresult = (e) => {
    let text = '';
    for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
    onText(text);
  };
  rec.onerror = () => {};
  try {
    rec.start();
  } catch {
    return () => {};
  }
  return () => {
    try {
      rec.abort();
    } catch {
      /* already stopped */
    }
  };
}
