// Bake the front view and hand-authored face materials into a 1024² UV atlas.
// Build only. Run in knowwhale/ with @napi-rs/canvas installed.
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas')
const { writeFileSync } = require('node:fs')
const atlas = createCanvas(1024, 1024)
const g = atlas.getContext('2d')
const path = (d, fill, stroke, width = 2) => {
  const shape = new Path2D(d)
  if (fill) { g.fillStyle = fill; g.fill(shape) }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(shape) }
}
function dot(x, y, rx, ry, color) {
  g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
  g.fill()
}
function material(u, v, zoom, paint) {
  g.save()
  g.translate(u, v)
  g.scale(zoom, zoom)
  g.lineCap = g.lineJoin = 'round'
  paint()
  g.restore()
}

// White outside the closed ink contours is not part of the mesh. Keep the
// white lace and the apron. Seed the open spaces between individual curls.
function silhouette(image) {
  const c = createCanvas(610, 790)
  const ctx = c.getContext('2d')
  ctx.drawImage(image, -98, -130)
  const rgba = ctx.getImageData(0, 0, 610, 790)
  const px = rgba.data
  const stack = [0, ...[[322,190],[195,584],[188,663],[187,637],[655,640],[642,560]].map(([x,y]) => x - 98 + (y - 130) * 610)]
  while (stack.length) {
    const i = stack.pop(), j = i * 4
    if (!px[j+3] || Math.min(px[j],px[j+1],px[j+2]) < 190) continue
    px[j+3] = 0
    stack.push(i-1,i+1,i-610,i+610)
  }
  ctx.putImageData(rgba, 0, 0)
  return c
}
async function bake() {
  const art = silhouette(await loadImage('assets/pet/main-character.png'))
  // A lock behind each temple, revealed when the fringe turns past it.
  material(966,178,.8, () => {
    const shade = g.createLinearGradient(-55,-80,54,132)
    shade.addColorStop(0,'#303766')
    shade.addColorStop(.62,'#485998')
    shade.addColorStop(1,'#3e508c')
    const contour = 'M-57 -131 C12 -109 44 -42 44 25 C44 89 48 131 5 159 Q12 146 9 134 Q-5 162 -57 145'
    path(contour+'Z',shade)
    path(contour,null,'#171934',3)
    path('M-27 -82 Q30 -37 28 42 Q19 -31 -27 -82','#5266a9')
    path('M-23 57 Q-7 119 -24 149 Q7 136 -4 58Z','#364478')
    path('M25 54 Q32 112 9 134',null,'#2b3563',2)
  })
  material(-98, -130, 1, () => {
    g.clip(new Path2D('M100 131H707V502L599 506L570 502Q562 556 484 566L487 550Q390 592 282 548L292 563Q230 569 205 510L100 519Z'))
    g.drawImage(art,98,130)
    // Skin inside the locks. The brows, lashes, iris and lips have separate UVs.
    path('M266 478Q299 446 315 397Q321 465 368 495L351 465Q380 499 413 498Q435 421 432 379Q458 446 504 476Q499 522 469 540L484 542C450 571 317 574 287 539L299 537Q275 529 266 478', '#fcefe9')
    path('M406 482L429 433L437 482Z','#fcefe9')
    const fringe = g.createLinearGradient(0,374,0,497)
    fringe.addColorStop(0,'#51619f')
    fringe.addColorStop(1,'#707fb9')
    path('M318 390Q318 454 366 494L350 464L377 488L374 498L387 492L413 497L405 480Q432 445 431 383Q370 372 318 390', fringe)
    path('M318 390Q318 454 366 494L350 464Q365 483 377 488L374 498L387 492L413 497L405 480Q432 445 431 383',null,'#181b3e',2)
    path('M391 439Q394 465 405 480M342 434Q346 455 350 464',null,'#3b497d',1.8)
    for (const x of [301,468]) {
      const blush = g.createRadialGradient(x,530,0,x,530,34)
      blush.addColorStop(0,'#ff978b80')
      blush.addColorStop(1,'#ffb09c00')
      dot(x,530,34,19,blush)
    }
  })
  material(-98, -42, 1, () => {
    g.clip(new Path2D('M100 532L213 507L261 526L326 557L459 557L556 518L614 505L700 550V920H100Z'))
    g.drawImage(art,98,130)
    path('M211 509L275 504L555 505L595 515L570 555L492 581L457 569L382 573L328 568L284 590L226 561Z','#404e87')
  })
  // Restore the curls and dress hidden behind the original sleeves.
  material(0,0,1, () => {
    path('M402 485L455 456L515 456L519 480L472 505Z','#42528b')
    for (const mirror of [false,true]) {
      g.save()
      if (mirror) { g.translate(586,0); g.scale(-1,1) }
      const shade = g.createLinearGradient(120,557,168,690)
      shade.addColorStop(0,'#435892')
      shade.addColorStop(1,'#7798ce')
      path('M190 576Q144 639 133 652L136 683L147 699L211 669L235 613L224 552L204 557Z',shade)
      path('M160 627Q118 697 169 712Q137 684 186 614Q207 593 213 574Q188 613 160 627','#5979ae')
      path('M174 607Q105 711 184 695Q130 704 174 607','#374e89')
      path('M225 545Q224 582 211 625L233 626L244 570Z','#303364','#151730',2.5)
      path('M229 616Q167 662 137 726L166 713L202 674L232 628Z','#303364')
      path('M228 618Q173 658 137 726', null,'#151730',3)
      path('M224 626Q193 648 191 669Q196 654 224 626','#475282')
      g.restore()
    }
  })
  // Articulated sleeves, scalloped lace, gold studs and curled fingers.
  for (const side of [0,1]) {
    material(704+174*side,874,1, () => {
      if (side) g.scale(-1,1)
      g.translate(-192,-620)
      const ink = '#161833'
      path('M212 553C182 560 197 593 177 608L153 640L186 665Q204 655 212 631Q224 627 231 599Q242 570 226 560Q219 553 212 553','#333467',ink,3)
      path('M180 605Q205 595 211 626Q198 609 182 616M174 630Q193 633 198 651L187 660Z','#242553')
      path('M201 568Q220 551 226 577Q213 564 201 575','#50528c')
      path('M144 660C122 692 164 708 171 674L155 659Z','#ffede4',ink,3)
      path('M145 688L148 681M154 692L158 684',null,'#aa635d',2)
      path('M150 650Q130 652 142 663Q141 672 153 671Q152 682 163 680Q169 693 181 670L177 658Z','#fff8ef',ink,2.7)
      path('M155 633Q174 649 190 658L178 677Q159 667 146 650Z','#292b56',ink,3)
      path('M157 637L186 659',null,'#efdfd2',2)
      dot(158,649,2.1,2.1,'#ffe8bb')
      dot(174,662,2.1,2.1,'#ffe8bb')
    })
  }
  material(949,551,1.8, () => {
    const pink = g.createRadialGradient(0,0,2,0,0,33)
    pink.addColorStop(0,'#ff5b709e')
    pink.addColorStop(1,'#ff799300')
    g.scale(1,.56)
    dot(0,0,33,33,pink)
    for (const x of [-11,0,11]) path('M'+x+' -8l-5 15',null,'#dd6876ae',3)
  })
  material(944,700,2, () => {
    path('M0 -19C-3 -10 -13 0 -12 8C-10 22 11 22 12 8Q13 0 0 -19','#69c8f8e6','#3c77b8',1.8)
    dot(-4,5,3,5,'white')
    path('M0 14Q6 13 7 8',null,'#c8ffff',2)
  })
  // Symmetrical eye components. The UV coordinates of the right eye are mirrored.
  material(800,120,2, () => {
    path('M-45 -16 Q-23 -45 32 -24 Q39 5 20 28 Q-35 43 -45 -16','#fffafa')
  })
  material(800,300,2, () => {
    const blue = g.createLinearGradient(0,-34,0,34)
    for (const [s,c] of [[0,'#111433'],[.35,'#26356d'],[.64,'#3564b2'],[.9,'#94d7ff'],[1,'#ffe4c6']]) blue.addColorStop(s,c)
    path('M-22 -29Q0 -38 23 -29Q32 12 16 29Q0 35 -16 29Q-31 15 -22 -29',blue,'#19254c',2.2)
    dot(2,0,5,8,'#131c4b')
    dot(1,19,17,9,'#9acfff99')
    dot(4,24,11,6,'#fff6e997')
    dot(-5,-14,5,5,'#fff')
    dot(9,-12,2.3,2.3,'#d3faff')
    dot(-19,14,2,2,'#fff')
  })
  material(800,420,2, () => {
    path('M-39 27Q-44 13 -55 6L-41 3L-43 -6L-31 -3Q-9 -16 23 -6L36 6Q9 0 -22 7Q-41 10 -39 27Z','#281726')
    path('M-37 5Q-6 -11 31 1Q-6 -21 -37 5','#452745')
  })
  material(800,520,2, () => path('M-31 6 Q-11 -10 18 0 Q-5 -1 -31 6','#573046','#40253d',1.8))
  material(800,634,3, () => {
    path('M-23 -11Q0 -15 23 -11C21 24 -19 24 -23 -11Z','#a13d56','#6f3349',3)
    path('M-16 5Q-4 -5 16 4Q3 23 -16 5','#ff8c94')
    path('M-20 -10Q0 -13 20 -10Q0 -3 -20 -10','#fffaf5')
    path('M-10 9Q-4 11 1 11',null,'#ffb6b4',1.7)
  })
  material(800,730,3, () => path('M-13 -1 Q0 7 13 -1',null,'#8b4a52',3))
  writeFileSync('assets/live2d/KnowWhale.png', atlas.toBuffer('image/png'))
}
bake()
