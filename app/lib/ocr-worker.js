/* Serves the language model from its text-encoded copy, then starts the recognizer. */
const realFetch = self.fetch.bind(self);
self.fetch = async (url, opts) => {
  if (!String(url).endsWith('eng.traineddata')) return realFetch(url, opts);
  const b64 = await (await realFetch(String(url).replace(/eng\.traineddata$/, 'eng.b64.txt'))).text();
  const bin = atob(b64), data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  return new Response(data);
};
importScripts('tesseract.worker.min.js');
