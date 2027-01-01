// Short, local intros. The build binds the exact caption to its audio and poses.
export const guides={
  tools:['Bookmark a tool to find it here again.','收藏常用工具，下次就能直接找到。'],
  games:['Pick a game and play right here.','选个游戏，打开就能玩。'],
  gyms:['Try a task, then compare the scores.','试试挑战，再来比比分数。'],
  articles:['Pick a topic or search by title.','按主题浏览，也可以搜标题。'],
  portfolio:['Drag to look around the gallery.','拖动画面，环顾展厅。'],
  datasets:['Open a category to see its datasets.','展开分类，查看可下载的数据。'],
  about:['I’m Kuro. Here’s what Kannmu works on.','我是 Kuro。这是涵无的研究和近况。'],
  error:['There’s nothing here.','这里什么都没有。'],
  friction:['Paste a draft to find hard-to-read sentences.','贴入英文，查看标记的句子。'],
  ladder:['With 4 credits, buy a chair to climb automatically.','攒够4份建材，买一把椅子就能自动攀升。'],
  spatial:['Open Inspector for the map.','检查器里有地图。'],
};
for(const [i,[en,zh]] of [['Good morning','早上好'],['Good afternoon','下午好'],['Good evening','晚上好'],['Welcome back','欢迎回来']].entries()) {
  for(const [j,[name,cn]] of [['Articles','文章'],['Tools','工具'],['Games','游戏']].entries()) {
    if(i!==3 && j!==0) continue;
    guides[`home${i}${j}`]=[`${en}, I’m Kuro. Take a look at ${name}.`,`${zh}，我是 Kuro。可以从${cn}开始逛。`];
  }
}
