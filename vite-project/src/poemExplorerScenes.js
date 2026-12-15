import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DataTexture, DirectionalLight,
  DynamicDrawUsage, Fog, Group, HemisphereLight, LineBasicMaterial, LineSegments,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, RingGeometry, Scene, SphereGeometry, TorusGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { poemSpaceLabels } from './poemExplorerThemes.js'

const playgroundGoal = ['playground-goal', 'word', '텅 빈 골대', 0, -6.05]
const playgroundRoof = ['playground-roof-note', 'note', '구령대 지붕 아래서 내려다본 운동장의 모습을 한 문장으로 떠올려 보세요.', -7.65, 1.35]

const themes = {
  library: {
    sky: 0xf2e9d5,
    start: { x: 0, z: 8.6 },
    bounds: { minX: -8.5, maxX: 8.5, minZ: -9.45, maxZ: 9.4 },
    build: buildLibrary,
    items: [
      ['library-page', 'word', '사각사각', -2.75, -.6],
      ['library-spine', 'word', '책등의 줄', -7.55, 2.1],
      ['library-light', 'word', '스탠드 불빛', -2.05, -.89],
      ['library-sleeping-paper', 'word', '잠든 종이들', 0, 6.55],
      ['library-sentence-bridge', 'word', '문장 징검다리', 2.75, -.6],
      ['library-footprintless-sunlight', 'word', '발자국 없는 햇살', 1.66, -8.6],
      ['library-quiet-breath', 'word', '조용한 숨소리', 0, -5.4],
      ['library-sound-note', 'note', '고요한 도서관에서 가장 작은 소리 하나를 골라 보세요.', 3.8, 3.0],
      ['library-shadow-note', 'note', '책상에 닿은 햇살의 모양을 다른 사물에 빗대어 보세요.', -3.8, -6.1],
    ],
  },
  park: {
    sky: 0xe9efe3,
    start: { x: 0, z: 11.6 },
    bounds: { minX: -12.5, maxX: 12.5, minZ: -11.8, maxZ: 12.8 },
    build: buildPark,
    items: [
      ['park-wind', 'word', '바람결', -4.1, 9.15],
      ['park-shade', 'word', '나뭇잎 그늘', -7.1, 4.8],
      ['park-ripple', 'word', '잔물결', 3.8, -3.4],
      ['park-cloud-shade', 'word', '구름이 건넨 그늘', 8.2, 2.2],
      ['park-running-shadow', 'word', '달아나는 그림자', 0, .3],
      ['park-breathing-track', 'word', '숨 고르는 트랙', -1.1, -4.1],
      ['park-whistling-wind', 'word', '휘파람 부는 바람', 5.5, 9.2],
      ['park-bench-note', 'note', '빈 벤치에 오래 머문 온도를 한 낱말로 적어 보세요.', 5.3, 5.7],
      ['park-leaf-note', 'note', '바람에 움직이는 잎을 보며 다시 들려주고 싶은 말을 골라 보세요.', 0, .3],
    ],
  },
  playground: {
    sky: 0xf2ede0,
    start: { x: 0, z: 11.2 },
    bounds: { minX: -13.75, maxX: 13.75, minZ: -12.05, maxZ: 13.1 },
    build: buildPlayground,
    items: [
      ['playground-prints', 'word', '이어지는 발자국', 0, 9.15],
      ['playground-field', 'word', '발끝의 흙', 5.2, .6],
      playgroundGoal,
      ['playground-running-shadow', 'word', '달아나는 그림자', -8.2, 5.6],
      ['playground-breathing-track', 'word', '숨 고르는 트랙', 9.2, -3.2],
      ['playground-whistling-wind', 'word', '휘파람 부는 바람', -8.2, -7.6],
      ['playground-echo-note', 'note', '텅 빈 운동장에 공이 한 번 튄다면, 그 소리를 어떤 말로 적고 싶나요?', 3.35, 5.55],
      playgroundRoof,
    ],
    rainItems: [
      ['playground-wet-shoes', 'word', '젖은 운동화', 0, 9.15],
      ['playground-puddle', 'word', '물웅덩이', 5.2, .6],
      playgroundGoal,
      ['playground-running-shadow', 'word', '달아나는 그림자', -8.2, 5.6],
      ['playground-breathing-track', 'word', '숨 고르는 트랙', 9.2, -3.2],
      ['playground-whistling-wind', 'word', '휘파람 부는 바람', -8.2, -7.6],
      ['playground-rain-note', 'note', '빗방울 소리에 귀를 기울여 보세요. 흙과 구령대 지붕에 비가 떨어질 때 소리가 어떻게 다를까요?', 3.35, 5.55],
      playgroundRoof,
    ],
  },
  classroom: {
    sky: 0xf4ecdc,
    start: { x: 0, z: 7.3 },
    bounds: { minX: -7.35, maxX: 7.35, minZ: -8.0, maxZ: 8.1 },
    build: buildClassroom,
    items: [
      ['classroom-sunlight', 'word', '창가에 앉은 빛', 0, 5.25],
      ['classroom-chalk', 'word', '분필 가루', 1.0, -6.2],
      ['classroom-chair', 'word', '빈 의자', 4.9, 5.15],
      ['classroom-chalk-stars', 'word', '분필 별가루', -4.8, -5.9],
      ['classroom-sun-note', 'note', '창문으로 들어온 빛이 책상 위에 어떤 모양을 그리는지 떠올려 보세요.', -6.15, -1.45],
      ['classroom-bell-note', 'note', '수업이 끝난 교실에 남은 작은 소리 하나를 골라 보세요.', 4.4, -5.85],
    ],
  },
}

function buildLibrary({ box, shape, group, obstacle }) {
  const floor = 0xd1af86
  const wall = 0xe9deca
  const wood = 0x8a664d
  const trim = 0xa47f5b

  box(0, -.13, 0, 18, .24, 20, floor)
  for (let x = -8; x <= 8; x++) box(x, -.006, 0, .018, .009, 20, 0xb49069)
  box(0, 2.65, -10, 18.25, 5.3, .25, wall)
  box(0, 2.65, 10, 18.25, 5.3, .25, wall)
  for (const x of [-9, 9]) {
    box(x, 2.65, 0, .22, 5.3, 20, wall)
    box(x * .985, .22, 0, .11, .32, 20, trim)
  }

  box(0, 3.3, -9.79, 7.0, 3.12, .14, trim)
  for (const x of [-1.66, 1.66]) {
    box(x, 3.35, -9.69, 3.21, 2.78, .08, 0xc9d9c9)
    box(x, 2.72, -9.63, 3.21, .88, .05, 0xadbc9e)
    box(x, 3.3, -9.55, 3.3, .065, .07, 0xf7ebd1)
  }
  box(0, 1.84, -9.46, 7.35, .16, .57, trim)
  box(0, .008, 6.8, 2.35, .015, 4.7, 0xa8ad89)

  const bookColors = [0x718565, 0x9ba584, 0xb4826b, 0xe7d0a3, 0x637b77, 0xc7a46e, 0xa66c55]
  for (const side of [-1, 1]) {
    for (const [index, z] of [-6.5, -2.2, 2.1].entries()) {
      const x = side * 7.55
      const shelf = group(x, 0, z, -side * Math.PI / 2)
      box(0, 1.62, -.31, 3.45, 3.24, .14, wood, shelf)
      for (const edge of [-1.65, 1.65]) box(edge, 1.62, 0, .14, 3.24, .74, trim, shelf)
      for (const y of [.12, 1.1, 2.09, 3.18]) box(0, y, 0, 3.44, .12, .76, trim, shelf)
      for (const [row, y] of [.18, 1.16, 2.15].entries()) {
        for (let book = 0; book < 8; book++) {
          const height = .51 + ((book + row * 2 + index) % 5) * .073
          const color = bookColors[(book + row + index * 2) % bookColors.length]
          box(-1.4 + book * .397, y + height / 2, .02, .33, height, .5, color, shelf)
        }
      }
      obstacle(x, z, .85, 3.45)
    }
  }

  for (const x of [-2.75, 2.75]) {
    const z = -.6
    box(x, .85, z, 2.75, .14, 1.65, trim)
    for (const dx of [-1.12, 1.12]) {
      for (const dz of [-.57, .57]) box(x + dx, .4, z + dz, .115, .8, .115, wood)
    }
    box(x - .38, .96, z + .13, .51, .09, .67, 0x78896b)
    box(x - .38, .984, z + .13, .46, .055, .61, 0xf8ebd1)
    shape('cylinder', x + .7, .96, z - .29, .26, .075, .26, 0x806446)
    shape('cylinder', x + .7, 1.18, z - .29, .055, .43, .055, wood)
    shape('shade', x + .7, 1.47, z - .29, .58, .29, .58, 0xe8b975)
    obstacle(x, z, 2.75, 1.65)
  }
  for (const z of [-5.4, 1.7, 7]) {
    shape('cylinder', 0, 4.74, z, .048, .62, .048, wood)
    shape('shade', 0, 4.34, z, 1.03, .29, 1.03, 0xe6b777)
    shape('cylinder', 0, 4.19, z, .76, .045, .76, 0xffedb7)
  }
}

function buildPark({ box, shape, ellipse, obstacle }) {
  box(0, -.16, 0, 42, .28, 46, 0xa9b896)
  box(0, -.012, .3, 2.8, .035, 26.2, 0xe5d3ad)
  box(0, -.012, 3.65, 22.5, .038, 1.65, 0xe5d3ad)
  ellipse(6.8, .004, -6.25, 8.5, 5.65, 0xd7d6af)
  ellipse(6.8, .012, -6.25, 7.8, 5.03, 0x8db5a8)
  ellipse(6.4, .02, -6.9, 3.2, .09, 0xadcbb8)
  ellipse(7.5, .022, -5.65, 2.45, .07, 0xadcbb8)
  obstacle(6.8, -6.25, 7.45, 4.7)

  const trees = [
    [-4.1, 9.15, 1.05], [5.5, 9.2, .9], [-7.1, 4.8, .91], [9.3, 3.75, 1.01],
    [-3.4, -.35, 1.05], [3.95, -.75, .84], [-9.45, -1.6, 1.12], [10.7, -.95, .96],
    [-6.4, -5.25, .94], [-2.5, -9.2, 1.03], [4.15, -10.35, 1.13], [10.95, -9.8, .88],
  ]
  const crowns = [0x789567, 0x9cac73, 0x8ba07a, 0xb1b87d]
  trees.forEach(([x, z, size], index) => {
    ellipse(x + .35, .003, z + .2, 2.25 * size, 1.32 * size, 0x94a482)
    shape('cylinder', x, size * 1.23, z, size * .43, size * 2.48, size * .43, 0x8d7055)
    shape('round', x, size * 2.85, z, size * 2.5, size * 2.1, size * 2.3, crowns[index % crowns.length])
    shape('round', x + size * .65, size * 2.66, z + size * .34, size * 1.43, size * 1.43, size * 1.51, crowns[(index + 1) % crowns.length])
    shape('round', x - size * .43, size * 3.35, z - size * .24, size * 1.37, size * 1.43, size * 1.35, crowns[(index + 2) % crowns.length])
    obstacle(x, z, .55 * size, .55 * size)
  })
  for (const [x, z] of [[5.3, 5.7], [-5.7, -3.0], [9.05, -3.1]]) {
    for (const dx of [-.78, .78]) {
      box(x + dx, .23, z, .13, .43, .64, 0x61725d)
      box(x + dx, .68, z - .27, .09, .72, .1, 0x61725d)
    }
    for (const dz of [-.22, 0, .22]) box(x, .47, z + dz, 2.05, .09, .19, 0xb28e64)
    for (const y of [.77, .985]) box(x, y, z - .27, 2.05, .16, .085, 0xb28e64)
    obstacle(x, z, 2.06, .74)
  }

  for (const x of [-18, -9, 0, 10, 20]) {
    shape('round', x, -1.7, -17.5, 17, 8, 8.5, 0x98ac92)
  }
  for (let index = 0; index < 26; index++) {
    const x = (index % 2 ? -1 : 1) * (1.76 + (index % 5) * .25)
    const z = 11 - index * .87
    shape('round', x, .09, z, .16, .16, .16, index % 3 ? 0xf3eac5 : 0xe2b85f)
  }
}

function buildPlayground({ box, shape, ellipse, ring, obstacle }, rainy) {
  const wood = 0x9b7d61
  const cream = 0xf2e9d5
  const fieldLine = 0xe7e5ca
  box(0, -.17, 0, 44, .28, 44, rainy ? 0x9ea992 : 0xaab697)
  ellipse(0, .004, 0, 25.8, 20.5, rainy ? 0xb48f7b : 0xc9977b)
  ellipse(0, .009, 0, 19.7, 15.8, rainy ? 0x96a083 : 0xa1af86)
  for (const [width, depth] of [[21.65, 17.23], [23.55, 18.74], [25.46, 20.25]]) {
    ring(0, .016, 0, width, depth, cream)
  }
  for (const x of [-6.25, 6.25]) box(x, .022, 0, .055, .01, 10.4, fieldLine)
  for (const z of [-5.2, 0, 5.2]) box(0, .022, z, 12.55, .01, .055, fieldLine)
  ring(0, .031, 0, 3.4, 3.4, fieldLine)

  const goalZ = -6.95
  for (const x of [-2.08, 2.08]) {
    box(x, 1.08, goalZ, .12, 2.16, .12, cream)
    box(x, 1.08, goalZ - 1.12, .08, 2.16, .08, cream)
    box(x, 2.14, goalZ - .56, .08, .08, 1.15, cream)
  }
  box(0, 2.16, goalZ, 4.28, .12, .12, cream)
  box(0, 2.13, goalZ - 1.12, 4.24, .08, .08, cream)
  for (let x = -1.8; x <= 1.85; x += .4) box(x, 1.05, goalZ - 1.1, .024, 2.06, .02, 0xd4d6c2)
  for (let y = .31; y < 2.1; y += .32) box(0, y, goalZ - 1.09, 4.1, .023, .019, 0xd4d6c2)
  obstacle(0, goalZ - .45, 4.28, 1.42)

  const stageX = -8.4
  const stageZ = -1.8
  box(stageX, .26, stageZ, 4.5, .52, 2.8, 0xcfc2ad)
  box(stageX, .14, stageZ + 1.63, 2.6, .28, .54, 0xbda88e)
  for (const x of [stageX - 1.8, stageX + 1.8]) {
    for (const z of [stageZ - .91, stageZ + .91]) box(x, 1.66, z, .16, 2.35, .16, wood)
  }
  const roof = box(stageX, 2.94, stageZ, 4.84, .2, 2.8, 0x6c806a)
  roof.rotation.x = -.12
  box(stageX, 2.97, stageZ + 1.37, 4.84, .19, .12, 0x8e9d81)
  obstacle(stageX, stageZ + .19, 4.5, 3.32)

  const hoopX = 9.25
  const hoopZ = 1.35
  box(hoopX + .35, .036, 4.35, 3.75, .027, 5, 0xb4b8a6)
  box(hoopX, 1.39, hoopZ, .16, 2.78, .16, 0x687b6e)
  box(hoopX, 2.7, hoopZ + .13, 1.55, .91, .13, cream)
  box(hoopX, 2.7, hoopZ + .2, .55, .37, .028, 0xb08570)
  box(hoopX, 2.7, hoopZ + .224, .47, .29, .023, cream)
  box(hoopX, 2.45, hoopZ + .26, .12, .065, .22, 0x985d45)
  const rim = shape('hoop', hoopX, 2.45, hoopZ + .55, .59, .59, .59, 0x985d45)
  rim.rotation.x = -Math.PI / 2
  obstacle(hoopX, hoopZ, .66, .7)

  for (const y of [.5, .96]) {
    box(0, y, -12.7, 28.8, .13, .12, wood)
    for (const x of [-14.4, 14.4]) box(x, y, -3.35, .12, .13, 18.8, wood)
  }
  for (let x = -14.4; x <= 14.5; x += 3.2) box(x, .62, -12.7, .16, 1.26, .16, wood)
  for (const x of [-14.4, 14.4]) {
    for (const z of [-9.5, -6.35, -3.2, 0, 3.15, 6.05]) box(x, .62, z, .16, 1.26, .16, wood)
  }
  const trees = [[-15.3, 5.2], [15.45, 7.15], [-13.4, -11.6], [-8.7, -14.3], [-3.8, -14.8], [2.0, -14.7], [7.6, -14.8], [13.4, -12.4], [15.2, -4.4]]
  for (const [index, [x, z]] of trees.entries()) {
    const height = 2.35 + (index % 3) * .36
    ellipse(x + .25, .001, z + .1, 2.4, 1.4, 0x89977e)
    shape('cylinder', x, height / 2, z, .34, height, .34, 0x886d56)
    shape('round', x, height + .32, z, 2.35, 1.88, 2.1, 0x7e9775)
    shape('round', x + .53, height + .79, z - .33, 1.74, 1.5, 1.55, 0x9ba98a)
    obstacle(x, z, .5, .5)
  }

  if (rainy) {
    for (const [x, z, width, depth] of [[2.2, 8.1, 2.55, 1.1], [5.2, .6, 2.65, 1.4], [-4.2, 3.9, 2.8, 1.12]]) {
      ellipse(x, .044, z, width, depth, 0x879e9c)
      ellipse(x + .12, .048, z - .1, width * .6, depth * .12, 0xbccfc7)
    }
  }
}

function buildClassroom({ box, obstacle }) {
  const wall = 0xeae2d1
  const cream = 0xf1e8d6
  const wood = 0xac8965
  const frame = 0xa58d71
  const legs = 0x787e6d
  box(0, -.13, 0, 16, .24, 17.8, 0xd7ba94)
  box(0, 2.23, -8.7, 16, 4.46, .22, wall)
  box(0, 2.23, 8.7, 16, 4.46, .22, wall)
  box(0, 4.46, 0, 16, .16, 17.6, cream)
  for (const x of [-7.91, 7.91]) {
    box(x, 2.23, 0, .22, 4.46, 17.62, wall)
    box(x * .982, .24, 0, .11, .32, 17.4, wood)
  }
  for (let z = -8; z <= 8; z++) box(0, -.006, z, 15.6, .009, .021, 0xc2a380)

  box(0, 2.42, -8.52, 7.9, 2.35, .13, frame)
  box(0, 2.44, -8.431, 7.55, 2.0, .08, 0x58705a)
  box(0, 1.35, -8.34, 7.85, .08, .3, wood)
  box(-2.72, 1.43, -8.27, .25, .06, .078, cream)
  for (const [x, y, width] of [[-1.68, 2.86, 1.38], [-1.3, 2.66, 1.95], [-1.86, 2.47, 1.06]]) {
    box(x, y, -8.38, width, .027, .013, 0xd5dece)
  }
  box(-4.85, .55, -6.78, 2.3, 1.1, .98, wood)
  box(-4.85, 1.12, -6.78, 2.39, .11, 1.06, 0xc19e76)
  obstacle(-4.85, -6.78, 2.39, 1.06)

  for (const z of [-4.45, -.62, 3.21]) {
    box(-7.72, 2.73, z, .12, 2.14, 3.23, frame)
    box(-7.64, 2.73, z, .055, 1.89, 2.96, 0xcfdfd1)
    box(-7.607, 2.16, z, .06, .62, 2.96, 0xb8c9ae)
    box(-7.557, 2.75, z, .08, 1.96, .061, cream)
    box(-7.556, 2.65, z, .07, .064, 3.02, cream)
    box(-7.56, 1.68, z, .47, .11, 3.32, wood)
    box(-5.85, .014, z + .43, 2.95, .01, 2.15, 0xe8cfa3).rotation.y = -.19
  }

  for (const x of [-4.5, -2.15, 2.15, 4.5]) {
    for (const z of [-3.45, -.35, 2.75]) {
      box(x, .83, z, 1.65, .11, .93, 0xc09b73)
      box(x, .66, z, 1.39, .071, .68, wood)
      for (const dx of [-.67, .67]) {
        for (const dz of [-.34, .34]) box(x + dx, .39, z + dz, .079, .78, .079, legs)
        box(x + dx * .51, .42, z + 1.15, .07, .84, .07, legs)
      }
      box(x, .43, z + .94, .76, .093, .64, wood)
      box(x, .78, z + 1.22, .75, .31, .065, 0xb3936e)
      obstacle(x, z + .42, 1.65, 1.79)
    }
  }
  for (const z of [-4.7, -.6, 3.5]) box(0, 4.21, z, 3.55, .16, .36, 0xfff1cc)
}

function createRain(scene) {
  const radius = 12
  const height = 7.6
  const positions = new Float32Array(160 * 6)
  for (let index = 0; index < positions.length; index += 6) {
    positions[index] = (Math.random() * 2 - 1) * radius
    positions[index + 1] = Math.random() * height
    positions[index + 2] = (Math.random() * 2 - 1) * radius
  }
  const position = new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', position)
  const material = new LineBasicMaterial({ color: 0x788f97, transparent: true, opacity: .55, depthWrite: false })
  const lines = new LineSegments(geometry, material)
  lines.frustumCulled = false
  scene.add(lines)
  let targetOpacity = .55

  return {
    update(elapsed, cameraPosition) {
      material.opacity += (targetOpacity - material.opacity) * Math.min(1, elapsed * 2.5)
      if (targetOpacity > .01) lines.visible = true
      else if (material.opacity < .025) lines.visible = false
      lines.position.set(cameraPosition.x, 0, cameraPosition.z)
      for (let index = 0; index < positions.length; index += 6) {
        const x = positions[index] + .95 * elapsed
        const y = positions[index + 1] - 5.7 * elapsed
        positions[index] = x > radius ? x - 2 * radius : x
        positions[index + 1] = y < 0 ? y + height : y
        positions[index + 3] = positions[index] - .055
        positions[index + 4] = positions[index + 1] + .33
        positions[index + 5] = positions[index + 2]
      }
      position.needsUpdate = true
    },
    setAfterRain(value) { targetOpacity = value ? 0 : .55 },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

export function createPoemWorld(themeId, { rainy = false } = {}) {
  if (!Object.hasOwn(themes, themeId)) throw new Error('Unknown poem exploration theme')
  const theme = themes[themeId]
  const hasRain = themeId === 'playground' && rainy
  const sky = hasRain ? 0xdce5e0 : theme.sky
  const scene = new Scene()
  scene.background = new Color(sky)
  scene.fog = new Fog(sky, 13, 35)
  const ambient = new HemisphereLight(0xfff6e6, 0xa1a88a, 2.2)
  scene.add(ambient)
  const sunlight = new DirectionalLight(0xffe9c0, hasRain ? 1.25 : 2.0)
  sunlight.position.set(-4, 9, 6)
  scene.add(sunlight)

  const geometries = {
    cylinder: new CylinderGeometry(.5, .5, 1, 24),
    shade: new CylinderGeometry(.26, .5, 1, 24),
    round: new SphereGeometry(.5, 24, 16),
    circle: new CircleGeometry(.5, 32),
  }
  if (themeId === 'playground') {
    geometries.ring = new RingGeometry(.991, 1, 64)
    geometries.hoop = new TorusGeometry(.5, .055, 6, 20)
  }
  const materials = new Map()
  const customGeometries = []
  const boxGeometryCache = new Map()
  const clayNoiseSize = 32
  const clayNoiseData = new Uint8Array(clayNoiseSize * clayNoiseSize * 4)
  for (let index = 0; index < clayNoiseSize * clayNoiseSize; index += 1) {
    const value = 214 + ((index * 37 + index * index * 13) % 19) - 9
    clayNoiseData.set([value, value, value, 255], index * 4)
  }
  const clayTexture = new DataTexture(clayNoiseData, clayNoiseSize, clayNoiseSize)
  clayTexture.wrapS = RepeatWrapping
  clayTexture.wrapT = RepeatWrapping
  clayTexture.repeat.set(2, 2)
  clayTexture.needsUpdate = true
  const shadowSize = 32
  const shadowPixels = new Uint8Array(shadowSize * shadowSize * 4)
  for (let y = 0; y < shadowSize; y += 1) {
    for (let x = 0; x < shadowSize; x += 1) {
      const distance = Math.hypot((x - 15.5) / 15.5, (y - 15.5) / 15.5)
      const offset = (y * shadowSize + x) * 4
      shadowPixels.set([255, 255, 255, Math.round(Math.max(0, 1 - distance) ** 2 * 150)], offset)
    }
  }
  const shadowTexture = new DataTexture(shadowPixels, shadowSize, shadowSize)
  shadowTexture.needsUpdate = true
  const companionShadowMaterial = new MeshBasicMaterial({ color: 0x445043, map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false })
  const obstacles = []
  function shape(name, x, y, z, width, height, depth, color, parent = scene) {
    if (!materials.has(color)) materials.set(color, new MeshStandardMaterial({ color, roughness: .96, metalness: 0, bumpMap: clayTexture, bumpScale: .012 }))
    let geometry = geometries[name]
    if (name === 'box') {
      const key = `${width}:${height}:${depth}`
      geometry = boxGeometryCache.get(key)
      if (!geometry) {
        geometry = new RoundedBoxGeometry(width, height, depth, 3, Math.min(.075, Math.min(width, height, depth) * .22))
        boxGeometryCache.set(key, geometry)
        customGeometries.push(geometry)
      }
    }
    const mesh = new Mesh(geometry, materials.get(color))
    mesh.position.set(x, y, z)
    if (name !== 'box') mesh.scale.set(width, height, depth)
    parent.add(mesh)
    return mesh
  }
  const box = (...args) => shape('box', ...args)
  function group(x, y, z, angle = 0) {
    const node = new Group()
    node.position.set(x, y, z)
    node.rotation.y = angle
    scene.add(node)
    return node
  }
  function flat(name, x, y, z, width, depth, color) {
    const mesh = shape(name, x, y, z, width, depth, 1, color)
    mesh.rotation.x = -Math.PI / 2
    return mesh
  }
  const ellipse = (...args) => flat('circle', ...args)
  const ring = (x, y, z, width, depth, color) => flat('ring', x, y, z, width / 2, depth / 2, color)
  function obstacle(x, z, width, depth) {
    obstacles.push({ x, z, width, depth })
  }

  theme.build({ box, shape, group, ellipse, ring, obstacle }, hasRain)
  const rain = hasRain ? createRain(scene) : null
  const items = (hasRain ? theme.rainItems : theme.items)
    .filter(([, kind]) => kind === 'word')
    .map(([id, kind, text, x, z]) => ({ id, kind, text, x, z }))
  const seedMaterials = []
  const seedOrbs = items.map((item, index) => {
    const seed = group(item.x, .56, item.z)
    const colors = [0x9ab995, 0xe3b8a0, 0x9dc8d2, 0xd9c98d]
    const color = colors[index % colors.length]
    const core = shape('round', 0, 0, 0, .16, .2, .14, color, seed)
    core.material = core.material.clone()
    seedMaterials.push(core.material)
    core.material.emissive.setHex(color)
    core.material.emissiveIntensity = .1
    const leafA = shape('round', -.14, .12, 0, .18, .07, .055, 0x8eae88, seed)
    leafA.rotation.z = -.45
    const leafB = shape('round', .14, .16, -.01, .17, .065, .05, 0xb5c79a, seed)
    leafB.rotation.z = .45
    return { seed, core, phase: index * .83 }
  })
  function updateSeeds(time) {
    for (const { seed, core, phase } of seedOrbs) {
      const breath = .5 + .5 * Math.sin(time * .002 + phase)
      seed.position.y = .56 + .11 * Math.sin(time * .0015 + phase)
      seed.rotation.y = .13 * Math.sin(time * .0008 + phase)
      seed.scale.setScalar(.94 + breath * .1)
      core.material.emissiveIntensity = .06 + breath * .12
    }
  }
  const companion = group(0, 0, theme.start.z - 3.1)
  const companionShadow = new Mesh(geometries.circle, companionShadowMaterial)
  companionShadow.rotation.x = -Math.PI / 2
  companionShadow.scale.set(1.25, .62, 1)
  companionShadow.position.y = .012
  scene.add(companionShadow)
  shape('box', 0, .68, 0, .78, .86, .25, 0x70866b, companion)
  shape('box', 0, .7, .145, .59, .66, .045, 0xf4ead4, companion)
  shape('box', -.355, .68, .16, .07, .77, .07, 0x8da17c, companion)
  shape('round', -.13, .78, .19, .075, .095, .05, 0x35423a, companion)
  shape('round', .13, .78, .19, .075, .095, .05, 0x35423a, companion)
  shape('round', -.23, .61, .19, .075, .045, .035, 0xd89f84, companion)
  shape('round', .23, .61, .19, .075, .045, .035, 0xd89f84, companion)
  const leftFoot = shape('cylinder', -.18, .13, 0, .14, .28, .14, 0x56684f, companion)
  const rightFoot = shape('cylinder', .18, .13, 0, .14, .28, .14, 0x56684f, companion)
  const leftArm = shape('cylinder', -.48, .5, 0, .12, .32, .12, 0xc8a47d, companion)
  const rightArm = shape('cylinder', .48, .5, 0, .12, .32, .12, 0xc8a47d, companion)
  let companionYaw = Math.PI
  let companionPhase = 0
  let companionMoving = false
  companion.rotation.y = companionYaw
  function moveCompanion(dx, dz) {
    const beforeX = companion.position.x
    const beforeZ = companion.position.z
    const canOccupy = (x, z) => x >= theme.bounds.minX + .4 && x <= theme.bounds.maxX - .4 &&
      z >= theme.bounds.minZ + .4 && z <= theme.bounds.maxZ - .4 &&
      !obstacles.some(obstacle => Math.abs(x - obstacle.x) < obstacle.width / 2 + .4 && Math.abs(z - obstacle.z) < obstacle.depth / 2 + .4)
    if (canOccupy(beforeX + dx, beforeZ)) companion.position.x += dx
    if (canOccupy(companion.position.x, beforeZ + dz)) companion.position.z += dz
    const movedX = companion.position.x - beforeX
    const movedZ = companion.position.z - beforeZ
    if (Math.hypot(movedX, movedZ) > .0001) {
      companionYaw = Math.atan2(movedX, movedZ)
      companionMoving = true
    }
    return { x: companion.position.x, z: companion.position.z }
  }
  function getCompanionPose() {
    return { x: companion.position.x, y: companion.position.y, z: companion.position.z, yaw: companion.rotation.y }
  }
  function updateCompanion(elapsed) {
    const angle = Math.atan2(Math.sin(companionYaw - companion.rotation.y), Math.cos(companionYaw - companion.rotation.y))
    companion.rotation.y += angle * Math.min(1, elapsed * 8)
    if (companionMoving) companionPhase += elapsed * 11
    else companionPhase *= Math.max(0, 1 - elapsed * 10)
    const swing = Math.sin(companionPhase) * .16 * (companionMoving ? 1 : Math.min(1, companionPhase * 2))
    companion.position.y = .035 + (companionMoving ? .025 * Math.abs(Math.sin(companionPhase)) : 0)
    companionShadow.position.x = companion.position.x
    companionShadow.position.z = companion.position.z
    leftFoot.rotation.z = swing
    rightFoot.rotation.z = -swing
    leftArm.rotation.z = -rightFoot.rotation.z * .65
    rightArm.rotation.z = -leftFoot.rotation.z * .65
    companionMoving = false
  }
  const lensPalettes = {
    dawn: { background: 0xd8e4df, fog: 0xd8e4df, near: 13, far: 35, ambient: 0xeff4e8, ground: 0x9bab96, light: 0xffefd3, intensity: 1.55 },
    sunset: { background: 0xe9c9aa, fog: 0xe9c9aa, near: 10, far: 31, ambient: 0xffe1c1, ground: 0xb28d70, light: 0xffbd82, intensity: 2.0 },
    afterRain: { background: 0xc9e2e0, fog: 0xc9e2e0, near: 16, far: 40, ambient: 0xe2f2e7, ground: 0x88aa9e, light: 0xfff4d9, intensity: 2.15 },
  }
  let currentLens = 'dawn'
  let visualStyle = 'clay'
  let lensTransition = null
  let materialTransition = null
  function styledPalette(palette) {
    if (visualStyle === 'clay') return palette
    const pastelSky = new Color(palette.background).lerp(new Color(0xffefd9), .58).getHex()
    return {
      ...palette,
      background: pastelSky,
      fog: new Color(pastelSky).lerp(new Color(0xf6e9f3), .18).getHex(),
      ambient: 0xfff8ee,
      ground: 0xc8b9c3,
      light: 0xffdfbd,
      intensity: Math.max(2.55, palette.intensity + .72),
    }
  }
  function setLens(id) {
    if (!lensPalettes[id]) return
    currentLens = id
    const palette = styledPalette(lensPalettes[id])
    rain?.setAfterRain(id === 'afterRain')
    lensTransition = {
      elapsed: 0,
      duration: visualStyle === 'storybook' ? .38 : .32,
      from: { background: scene.background.clone(), fog: scene.fog.color.clone(), fogNear: scene.fog.near, fogFar: scene.fog.far, ambientSky: ambient.color.clone(), ambientGround: ambient.groundColor.clone(), light: sunlight.color.clone(), intensity: sunlight.intensity },
      to: palette,
    }
  }
  function setVisualStyle(id) {
    if (!['clay', 'storybook'].includes(id) || id === visualStyle) return
    visualStyle = id
    materialTransition = [...materials.values()].map(material => {
      if (!material.userData.baseColor) material.userData.baseColor = material.color.clone()
      const base = material.userData.baseColor
      const target = base.clone()
      if (visualStyle === 'storybook') {
        const hsl = {}
        base.getHSL(hsl)
        target.setHSL(hsl.h, Math.min(.88, hsl.s * .82 + .04), Math.min(.9, hsl.l * 1.2 + .1))
      }
      material.bumpMap = visualStyle === 'clay' ? clayTexture : null
      material.bumpScale = visualStyle === 'clay' ? .012 : 0
      material.roughness = visualStyle === 'clay' ? .96 : .7
      material.needsUpdate = true
      return { material, from: material.color.clone(), to: target }
    })
    setLens(currentLens)
  }
  function updateLens(elapsed) {
    if (lensTransition) {
      lensTransition.elapsed = Math.min(1, lensTransition.elapsed + elapsed / lensTransition.duration)
      const progress = lensTransition.elapsed * lensTransition.elapsed * (3 - 2 * lensTransition.elapsed)
      const { from, to } = lensTransition
      scene.background.copy(from.background).lerp(new Color(to.background), progress)
      scene.fog.color.copy(from.fog).lerp(new Color(to.fog), progress)
      scene.fog.near = from.fogNear + (to.near - from.fogNear) * progress
      scene.fog.far = from.fogFar + (to.far - from.fogFar) * progress
      ambient.color.copy(from.ambientSky).lerp(new Color(to.ambient), progress)
      ambient.groundColor.copy(from.ambientGround).lerp(new Color(to.ground), progress)
      sunlight.color.copy(from.light).lerp(new Color(to.light), progress)
      sunlight.intensity = from.intensity + (to.intensity - from.intensity) * progress
      if (progress >= 1) lensTransition = null
    }
    if (materialTransition) {
      materialTransition.elapsed = (materialTransition.elapsed || 0) + elapsed
      const amount = Math.min(1, materialTransition.elapsed / (visualStyle === 'storybook' ? .38 : .32))
      const progress = amount * amount * (3 - 2 * amount)
      for (const { material, from, to } of materialTransition) material.color.copy(from).lerp(to, progress)
      if (progress >= 1) materialTransition = null
    }
  }
  const setMoodLens = id => setLens(id)
  setLens(currentLens)

  return {
    title: hasRain ? '비 오는 운동장' : poemSpaceLabels[themeId],
    scene, start: theme.start, bounds: theme.bounds, obstacles, items, rain, updateLens, setMoodLens, setVisualStyle, updateCompanion, moveCompanion, getCompanionPose, updateSeeds,
    dispose() {
      rain?.dispose()
      for (const geometry of Object.values(geometries)) geometry.dispose()
      for (const geometry of customGeometries) geometry.dispose()
      for (const material of materials.values()) material.dispose()
      for (const material of seedMaterials) material.dispose()
      companionShadowMaterial.dispose()
      clayTexture.dispose()
      shadowTexture.dispose()
      scene.clear()
    },
  }
}
