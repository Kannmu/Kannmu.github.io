// The only producer boundary. A pull can split simultaneous attacks. Never run
// two next() calls in parallel, even when the producer becomes asynchronous.
const locationOfScore = new URL('./score.mjs', import.meta.url);
locationOfScore.search = location.search;
const score = import(locationOfScore.href);
let stream;
let requests = Promise.resolve();
self.onmessage = ({ data }) => {
  requests = requests.then(async () => {
    if (data.close) {
      await stream?.return?.();
      self.close();
      return;
    }
    stream ??= await (await score).openStream(data.seed);
    const batch = [];
    while (batch.length < data.count) {
      const { value, done } = await stream.next();
      if (done) throw Error('Unexpected end of note stream');
      batch.push(value);
    }
    postMessage({ batch });
  }).catch(() => postMessage({ error: true }));
};
