import test from 'node:test';
import assert from 'node:assert/strict';
import {poseAt} from '../public/js/kuro/draw.mjs';
import {quantize} from '../scripts/site/kuro/quantize.mjs';

test('mouth interpolation follows the audio clock and closes at silence',()=>{
  assert.deepEqual(poseAt([0,0,0,1,1,1],.02,1,true),[2.5,1.5,0,0]);
  assert.deepEqual(poseAt(null,0,2.12,true),[0,0,4,0]);
});
test('motion quantization retains protobuf offsets and per-group polarity',()=>{
  const graph=Buffer.concat([Buffer.from([58,136,4,42,133,4,16,10,74,128,4]),Buffer.alloc(512)]);
  graph.writeUInt16LE(0x3c00,11);graph.writeUInt16LE(0xc000,267);
  const {runs,size,bytes}=quantize(graph);
  assert.deepEqual(runs,[[11,523]]);
  assert.equal(bytes.readInt8(size+4),127);
  assert.equal(bytes.readInt8(size+136),-127);
  assert.equal(bytes.readFloatLE(size+132),2*bytes.readFloatLE(size));
  assert.deepEqual(bytes.subarray(0,11),graph.subarray(0,11));
});
