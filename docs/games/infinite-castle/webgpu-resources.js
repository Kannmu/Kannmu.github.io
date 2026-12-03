export function gpuBuffer(device, label, dataOrSize, usage) {
  const data = typeof dataOrSize === 'number' ? null : dataOrSize;
  const size = Math.max(4, Math.ceil((data?.byteLength ?? dataOrSize) / 4) * 4);
  const buffer = device.createBuffer({
    label,
    size,
    usage: usage | GPUBufferUsage.COPY_DST,
    mappedAtCreation: !!data,
  });
  if (data) {
    new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    buffer.unmap();
  }
  return buffer;
}
export function bind(device, pipeline, index, ...items) {
  return device.createBindGroup({
    layout: pipeline.getBindGroupLayout(index),
    entries: items.map((item, k) => ({
      binding: Array.isArray(item) ? item[0] : k,
      resource: ((v) => (v instanceof GPUBuffer ? { buffer: v } : v))(Array.isArray(item) ? item[1] : item),
    })),
  });
}
export async function compute(device, label, code, entryPoint) {
  return device.createComputePipelineAsync({
    label,
    layout: 'auto',
    compute: { module: device.createShaderModule({ label, code }), entryPoint },
  });
}
export function dispatch(encoder, pipeline, groups, x, y = 1, z = 1) {
  if (!x) return;
  const pass = encoder.beginComputePass({ label: pipeline.label });
  pass.setPipeline(pipeline);
  groups.forEach((g, i) => pass.setBindGroup(i, g));
  pass.dispatchWorkgroups(x, y, z);
  pass.end();
}
