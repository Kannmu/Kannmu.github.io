// Ordered by discovery, with names shared by the journal and the in-world markers.
export const places = {
  skiff: ['The roadstead','外海小舟'], sail: ['Linen sail','帆船'],
  quay: ['Pilgrim’s quay','朝圣码头'], harbor: ['The landing','靠岸处'], pier: ['Beacon pier','引灯台'],
  crossing: ['First span','桥头'], bridge: ['Sea bridge','跨海桥'], tide: ['Gate approach','门前水道'],
  gate: ['Twin gates','双塔门'], rock: ['West bastion','西岸棱堡'], steps: ['The ascent','大阶梯'],
  grove: ['Fountain walk','引水渠'], lookout: ['South watch','南哨塔'], rise: ['Sun steps','向阳阶'],
  keep: ['Triple arch','三券门'], court: ['Court of winds','风庭'], basin: ['The fountain','叠水池'],
  east: ['East court','东庭'], gallery: ['West arcade','西拱廊'], west: ['The colonnade','列柱间'],
  wall: ['The battlements','城垛'], portal: ['Bronze lanterns','铜灯门'], threshold: ['Amber vault','琥珀甬道'],
  oculus: ['Eye of the sky','穹顶水厅'], balcony: ['Poolside','池畔'], lantern: ['Pilgrim’s stair','回望台'],
  moon: ['Moon gate','月门'], mirror: ['Mirror pool','镜池'], ribs: ['Ribbed vault','肋拱厅'],
  spring: ['The cascade','涌泉池'], crown: ['West spire','西塔顶'], north: ['High watch','云上哨塔'],
  sound: ['The strait','北海峡'],
};

export const paths = [
  'skiff quay pier crossing bridge tide gate steps rise keep court basin portal threshold oculus balcony lantern',
  'skiff sail harbor pier', 'gate rock', 'gate lookout', 'steps grove lookout', 'grove east',
  'court east portal', 'basin gallery west portal', 'gallery wall crown north sound',
  'east moon mirror north', 'lantern spring ribs west', 'spring crown', 'sound mirror',
];

export const rad = Math.PI / 180;
export const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
export function connections(survey) {
  const graph = Object.fromEntries(Object.keys(places).map(k => [k,[]]));
  function add(from,to) {
    const [x,y,z] = survey[from], [a,b,c] = survey[to];
    const heading = Math.atan2(a-x,b-y);
    graph[from].push({ to, heading, slope: Math.atan2(c-z,Math.hypot(a-x,b-y)) });
  }
  for (const path of paths) {
    const keys = path.split(' ');
    for (let i=1; i<keys.length; i++) {
      add(keys[i-1],keys[i]);
      add(keys[i],keys[i-1]);
    }
  }
  return graph;
}

export function facing(edges,yaw) {
  let nearest, angle = 1.36;
  for (const edge of edges) {
    const d = Math.abs(wrap(edge.heading - yaw));
    if (d < angle) { nearest = edge; angle = d; }
  }
  return nearest;
}
