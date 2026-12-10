export function transformedBounds(box) {
  const angle=(box.rotation||0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const corners=[[0,0],[box.width,0],[0,box.height],[box.width,box.height]].map(([x,y])=>[box.x+c*x-s*y,box.y+s*x+c*y]);
  return {left:Math.min(...corners.map(p=>p[0])),top:Math.min(...corners.map(p=>p[1])),right:Math.max(...corners.map(p=>p[0])),bottom:Math.max(...corners.map(p=>p[1]))};
}
export function fitElementToPage(box,page) {
  let bounds=transformedBounds(box);
  const scale=Math.min(1,page.width/(bounds.right-bounds.left),page.height/(bounds.bottom-bounds.top));
  const next={...box,width:box.width*scale,height:box.height*scale};
  bounds=transformedBounds(next);
  next.x+=bounds.left<0?-bounds.left:bounds.right>page.width?page.width-bounds.right:0;
  next.y+=bounds.top<0?-bounds.top:bounds.bottom>page.height?page.height-bounds.bottom:0;
  return next;
}
