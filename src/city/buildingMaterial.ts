import { DoubleSide, MeshDepthMaterial, MeshStandardMaterial } from 'three'
import { cityTime, RISE_STARTS } from './cityClock.ts'

/**
 * The look of the buildings. The aim is a clean, stylized "game level" city
 * rather than a realistic one:
 *
 *   - windows are fitted evenly to each wall, so none are cut off at corners
 *   - walls shade gently from a darker base to a brighter top
 *   - roofs are darker with a light rim, and walls have a thin bright top edge
 *   - lit windows fade on and off slowly instead of flickering
 *   - buildings rise out of the ground when a city appears, and sink when the
 *     legend's filter hides them
 *   - each kind of file has its own look, all painted onto the same box, so
 *     hovering, clicking, rising and filtering just work for every one:
 *       docs       a park: a flat green lawn with a hedge around it, and an edge in the language's color
 *       generated  a warehouse: ribbed walls, no windows, a band of color
 *       tests      a half-built tower: walls and scaffolding below, a bare steel frame on top,
 *                  a hoist, warning beacons and hazard stripes
 *       styles     a mural: bold blocks of paint instead of windows
 *       utils      an ordinary building with a cyan trim (and a power pylon, see RoofProps.tsx)
 *       tools      a workshop: orange trim, a roller door (and a hammer and wrench)
 *       config     a control box: a low dark cabinet with sliders on top
 *       examples   a show home: pale walls in a white frame (and a flag)
 *
 * All of this is done by adding a few lines to Three.js's standard material
 * shader. A shader is a small program that runs on the graphics card for every
 * corner (vertex shader) and every pixel (fragment shader) of every building,
 * which is why 20,000 animated buildings still cost almost nothing.
 */

/** How much of its height a building keeps when the legend's spotlight hides it. */
export const SUNK_HEIGHT = 0.3

/** How a building site (a test file) divides into finished floors and bare steel. The box, its shadow and its paint all need it. */
const SITE_FLOORS = /* glsl */ `
// A building site's floors are this tall.
const float CITY_SITE_FLOOR = 1.3;
// How many floors at the top of a building site are still a bare steel frame:
// about a third of them, on anything three floors or taller.
float citySiteOpenLevels(float height) {
  float levels = floor(height / CITY_SITE_FLOOR);
  return levels >= 3.0 ? clamp(floor(levels * 0.34 + 0.5), 1.0, 5.0) : 0.0;
}
`

/** Shared by the visible material and the shadow material, so shadows move with the buildings. */
const SHAPE_VERTEX_HEAD = /* glsl */ `${SITE_FLOORS}
uniform float uTime;
uniform float uCitySize;
uniform float uFilterTime; // when the language filter last changed
attribute vec2 aDim;       // hidden by the filter? x = before the change, y = now
attribute float aKind;     // what the building is drawn as: see vCityKind below

float cityHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

// 0 = flat on the ground, 1 = full height. Buildings near the city center
// start first. Each one overshoots a touch before settling ("ease out back").
float cityGrowth(vec2 origin) {
  float delay = ${RISE_STARTS.toFixed(2)} + length(origin) / uCitySize * 1.6 + cityHash(origin) * 0.3;
  float t = clamp((uTime - delay) / 1.0, 0.0, 1.0);
  float u = t - 1.0;
  return 1.0 + 2.1 * u * u * u + 1.1 * u * u;
}

// 0 = shown normally, 1 = hidden by the filter. Eases over about half a second.
float cityDimmed() {
  return mix(aDim.x, aDim.y, smoothstep(0.0, 0.5, uTime - uFilterTime));
}
`

/** The box shape runs from -0.5 to 0.5, so this scales it while keeping its base on the ground. */
const SHAPE_VERTEX_BODY = /* glsl */ `
#ifdef USE_INSTANCING
  vec2 cityOrigin = instanceMatrix[3].xz;
  float cityDim = cityDimmed();
  float cityGrown = cityGrowth(cityOrigin);
  float cityScale = cityGrown * mix(1.0, ${SUNK_HEIGHT.toFixed(2)}, cityDim);
  // The top of a building site is an open frame. The underside of its box moves up to where the finished
  // floors end, and is the concrete floor you look down on. Left at the bottom, it would share its place
  // with the ground, and the two would flash through each other at every movement of the camera.
  float cityFloors = length(instanceMatrix[1].xyz);
  float cityOpen = abs(aKind - 3.0) < 0.5 ? citySiteOpenLevels(cityFloors) * CITY_SITE_FLOOR / cityFloors : 0.0;
  #ifdef CITY_SHADOW
    if (position.y > 0.0) transformed.y -= cityOpen; // the bare frame lets the moonlight through
  #else
    if (cityOpen > 0.0 && normal.y < -0.5) transformed.y = 0.5 - cityOpen;
  #endif
  transformed.y = (transformed.y + 0.5) * cityScale - 0.5;
  // It comes up narrow and fills its lot on the way.
  transformed.xz *= smoothstep(-0.3, 0.6, cityGrown);
  // A building that is still level with the ground is not drawn. The two would share the same
  // place, and flash through each other.
  float cityRisen = cityGrown * length(instanceMatrix[1].xyz);
  if (cityGrown < 0.99 && cityRisen < max(0.05, uCitySize * 0.0004)) transformed = vec3(0.0);
  // A landmark has a shape of its own, drawn elsewhere (RoofProps.tsx). Its box shrinks to a point,
  // so it is neither drawn nor casts a shadow. Clicks still land, because picking uses its own boxes.
  if (abs(aKind - 8.0) < 0.5) transformed = vec3(0.0);
#endif
`

const LOOK_VERTEX_HEAD = /* glsl */ `
varying vec3 vCityLocal;  // where this point is on the unit box (-0.5 to 0.5)
varying vec3 vCityNormal; // which way the surface faces
varying vec3 vCitySize;   // the building's full width, height and depth
varying float vCitySeed;  // a random number per building
varying float vCityDim;   // 0 = normal, 1 = hidden by the filter
varying float vCityKind;  // 0 tower, 1 park, 2 warehouse, 3 building site, 4 mural, 5 utility, 6 workshop, 7 billboard, 8 landmark (not drawn), 9 show home, 10 control box
`

const LOOK_VERTEX_BODY = /* glsl */ `
vCityLocal = position;
vCityNormal = normal;
#ifdef USE_INSTANCING
  vCitySize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vCitySeed = cityHash(cityOrigin + 17.0);
  vCityDim = cityDim;
  vCityKind = aKind;
#else
  vCitySize = vec3(1.0);
  vCitySeed = 0.0;
  vCityDim = 0.0;
  vCityKind = 0.0;
#endif
`

const LOOK_FRAGMENT_HEAD = /* glsl */ `${SITE_FLOORS}
uniform float uTime;
varying vec3 vCityLocal;
varying vec3 vCityNormal;
varying vec3 vCitySize;
varying float vCitySeed;
varying float vCityDim;
varying float vCityKind;

float cityHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

// What the gaps in a building site's steel frame look like from far away: the concrete floor below, in the shade.
const vec3 CITY_SITE_HAZE = vec3(0.14, 0.15, 0.18);

// The paints a mural is made of. The building's own color is the most common.
vec3 cityMural(float pick, vec3 paint) {
  if (pick < 0.34) return paint;
  if (pick < 0.5) return vec3(1.0, 0.24, 0.58);
  if (pick < 0.66) return vec3(1.0, 0.8, 0.1);
  if (pick < 0.8) return vec3(0.1, 0.78, 0.95);
  if (pick < 0.92) return vec3(0.95, 0.95, 0.9);
  return vec3(1.0, 0.45, 0.1);
}

// A mural at one point of its wall: the paint, and how clear it is of the dark lines between the blocks (1 = clear).
vec4 cityMuralAt(vec2 block, float side, vec3 paint) {
  // Some rows are painted in wider blocks, and some blocks are cut corner to corner.
  float wide = step(0.55, cityHash(vec2(floor(block.y), side)));
  vec2 inBlock = vec2(block.x / (1.0 + wide), block.y);
  vec2 blockId = floor(inBlock);
  inBlock -= blockId;
  float cut = step(0.7, cityHash(blockId + side + 2.0)) * step(1.0, inBlock.x + inBlock.y);
  vec2 line = smoothstep(vec2(0.0), vec2(0.035, 0.03), inBlock);
  return vec4(cityMural(cityHash(blockId + side + cut * 5.0), paint), line.x * line.y);
}

// How much of this pixel lies where \`at\` is below \`edge\`, from 0 to 1. \`pixel\` is how far \`at\` moves
// from one pixel to the next. An edge drawn without this is either in a pixel or not. From far away it is
// thinner than a pixel, and it would sparkle at every movement of the camera.
float cityBelow(float edge, float at, float pixel) {
  return clamp((edge - at) / max(pixel, 0.0001) + 0.5, 0.0, 1.0);
}

// The same for a band: how much of this pixel lies between \`from\` and \`to\`.
float cityBetween(float from, float to, float at, float pixel) {
  float wide = max(pixel, 0.0001);
  return clamp((min(at + wide * 0.5, to) - max(at - wide * 0.5, from)) / wide, 0.0, 1.0);
}

// The same for a pattern that repeats at every whole number, like stripes, floors or window columns: how much
// of this pixel lies where the part of \`at\` after the comma is between \`from\` and \`to\`. It is exact, so from
// far away, with many repeats in one pixel, the pattern turns into its own average and nothing sparkles.
float cityRepeat(float from, float to, float at, float pixel) {
  float wide = max(pixel, 0.002);
  vec2 ends = vec2(at - wide * 0.5, at + wide * 0.5);
  vec2 sum = floor(ends) * (to - from) + clamp(fract(ends) - from, 0.0, to - from);
  return (sum.y - sum.x) / wide;
}

// A grid of bars, one at every whole number both ways: how much of this pixel they cover.
float cityGrid(vec2 at, vec2 halfWide, vec2 pixel) {
  return 1.0 - (1.0 - cityRepeat(0.5 - halfWide.x, 0.5 + halfWide.x, at.x + 0.5, pixel.x))
    * (1.0 - cityRepeat(0.5 - halfWide.y, 0.5 + halfWide.y, at.y + 0.5, pixel.y));
}

bool cityIs(float kind) {
  return abs(vCityKind - kind) < 0.5;
}
`

/** Runs right after the building's base color is known. */
const LOOK_FRAGMENT_COLOR = /* glsl */ `
float cityLit = 0.0;
float cityCover = 1.0; // how much of the pixel is covered. Less than 1 only in the open frame of a building site.
vec3 cityLitColor = vec3(1.0, 0.82, 0.55);
{
  // Both sides of every wall are drawn, so that a building site's open frame shows its far side
  // and the floor below it. Nothing else has an inside worth drawing.
  if (!gl_FrontFacing && (!cityIs(3.0) || citySiteOpenLevels(vCitySize.y) < 0.5)) discard;
  vec3 facing = abs(vCityNormal);
  vec3 cityPaint = diffuseColor.rgb;       // the building's own color, before any shading
  float heightAt = vCityLocal.y + 0.5;     // 0 at the base, 1 at the roof
  float above = heightAt * vCitySize.y;    // city units above the base
  // How many city units one pixel covers, along each side of the building.
  vec3 cityPixel = fwidth(vCityLocal) * vCitySize;
  float pixelUp = cityPixel.y;
  float pixelAcross = facing.x > 0.5 ? cityPixel.z : cityPixel.x;
  float pixelFlat = max(cityPixel.x, cityPixel.z);

  if (cityIs(7.0)) {
    // ---- A billboard (images, fonts, media): a framed picture on both wide faces ----
    vec3 frame = vec3(0.86, 0.88, 0.92);
    diffuseColor.rgb = frame * 0.55;
    if (facing.z > 0.5) {
      vec2 at = vec2(vCityLocal.x + 0.5, heightAt);
      vec2 fromEdge = min(at, 1.0 - at) * vCitySize.xy;
      float inFrame = 1.0 - cityBelow(0.14, min(fromEdge.x, fromEdge.y), max(pixelAcross, pixelUp));
      // The picture is the one every "image" icon uses: a sun over two hills.
      float shape = vCitySize.x / max(vCitySize.y, 0.01);
      float toSun = length((at - vec2(0.74, 0.7)) * vec2(shape, 1.0));
      float sun = cityBelow(0.13, toSun, fwidth(toSun));
      float overHill = min(at.y - 0.56 + abs(at.x - 0.36) * 1.25 * shape * 0.6, at.y - 0.42 + abs(at.x - 0.72) * 1.1 * shape * 0.6);
      float hills = cityBelow(0.0, overHill, fwidth(overHill));
      vec3 picture = mix(cityPaint * mix(0.75, 1.15, at.y), vec3(1.0, 0.95, 0.7), sun);
      picture = mix(picture, cityPaint * 0.3, hills);
      diffuseColor.rgb = mix(frame, picture, inFrame);
      // Billboards are lit, like real ones at night.
      cityLit = mix(0.25, 0.5, inFrame);
      cityLitColor = diffuseColor.rgb;
    }
  } else if (cityIs(2.0)) {
    // ---- A warehouse: slate gray, no windows, language color as a band ----
    vec3 paint = diffuseColor.rgb;
    vec3 slate = mix(vec3(0.21, 0.25, 0.33), paint, 0.14);
    if (facing.y < 0.5) {
      float wallWidth = facing.x > 0.5 ? vCitySize.z : vCitySize.x;
      float across = ((facing.x > 0.5 ? vCityLocal.z : vCityLocal.x) + 0.5) * wallWidth;
      // Ribbed metal walls.
      float rib = mix(0.9, 1.06, cityRepeat(0.46, 0.96, across / 0.42, pixelAcross / 0.42));
      diffuseColor.rgb = slate * rib * mix(0.7, 1.05, heightAt) * mix(0.72, 1.0, smoothstep(0.0, 0.6, above));
      // The painted band runs around the top of the walls.
      float bandFrom = vCitySize.y * 0.62;
      float band = cityBetween(bandFrom, vCitySize.y - 0.12, above, pixelUp);
      diffuseColor.rgb = mix(diffuseColor.rgb, paint * 0.95, band);
      cityLit = band * 0.1;
      cityLitColor = paint;
    } else if (vCityNormal.y > 0.5) {
      // Roof: dark, with a painted rim and a pale ridge line along its length.
      vec2 fromEdge = (0.5 - abs(vCityLocal.xz)) * vCitySize.xz;
      float rim = cityBelow(0.25, min(fromEdge.x, fromEdge.y), pixelFlat);
      float fromRidge = vCitySize.x > vCitySize.z ? abs(vCityLocal.z) * vCitySize.z : abs(vCityLocal.x) * vCitySize.x;
      float ridge = cityBetween(-0.07, 0.07, fromRidge, pixelFlat) * (1.0 - rim);
      diffuseColor.rgb = mix(slate * mix(0.8, 1.25, ridge), paint * 0.9, rim);
      cityLit = rim * 0.08;
      cityLitColor = paint;
    }
  } else if (cityIs(1.0)) {
    // ---- A park: a lawn with a darker hedge around it ----
    // The one place where a color is not the language: grass is green. The edge around it carries the language.
    vec3 grass = vec3(0.05, 0.328, 0.095);
    if (vCityNormal.y > 0.5) {
      vec2 fromEdge = (0.5 - abs(vCityLocal.xz)) * vCitySize.xz;
      float nearest = min(fromEdge.x, fromEdge.y);
      float edge = min(0.4, min(vCitySize.x, vCitySize.z) * 0.1);
      float hedge = cityBelow(edge + 0.27, nearest, pixelFlat);
      float rim = cityBelow(edge + 0.02, nearest, pixelFlat);
      // The lawn is a touch brighter toward the middle, so big parks do not look flat.
      float lawn = mix(0.92, 1.08, smoothstep(0.3, 1.6, nearest));
      diffuseColor.rgb = mix(grass * mix(lawn, 0.5, hedge), cityPaint, rim);
      cityLit = mix(mix(0.16, 0.05, hedge), 0.14, rim);
    } else {
      diffuseColor.rgb = cityPaint * 0.6;
      cityLit = 0.06;
    }
    cityLitColor = diffuseColor.rgb;
  } else if (cityIs(10.0)) {
    // ---- A control box (config): a low dark cabinet. Its top is a panel of sliders, each set differently ----
    vec3 cabinet = mix(vec3(0.15, 0.18, 0.24), cityPaint, 0.3);
    vec3 mint = vec3(0.37, 0.92, 0.83);
    if (vCityNormal.y > 0.5) {
      float lanes = max(2.0, floor(vCitySize.x / 0.55));
      float lane = (vCityLocal.x + 0.5) * lanes;
      float fromTrack = abs(fract(lane) - 0.5) * vCitySize.x / lanes; // city units from the middle of the nearest slider
      float along = vCityLocal.z + 0.5;                              // 0 at the back, 1 at the front
      float pixelAlong = cityPixel.z;
      float inPanel = cityBetween(0.14, 0.86, along, pixelAlong / vCitySize.z);
      float sharp = 1.0 - smoothstep(0.25, 0.6, fwidth(lane));       // far away the sliders blur into the panel
      float track = cityBetween(-0.04, 0.04, fromTrack, cityPixel.x) * inPanel * sharp;
      float setTo = mix(0.22, 0.78, cityHash(vec2(floor(lane), vCitySeed * 91.0)));
      float knob = cityBetween(-0.13, 0.13, fromTrack, cityPixel.x) * cityBetween(-0.08, 0.08, (along - setTo) * vCitySize.z, pixelAlong) * sharp;
      vec2 fromEdge = (0.5 - abs(vCityLocal.xz)) * vCitySize.xz;
      float rim = cityBelow(0.12, min(fromEdge.x, fromEdge.y), pixelFlat);
      diffuseColor.rgb = mix(mix(cabinet * 1.25, vec3(0.03, 0.04, 0.06), track), mint, max(knob, rim * 0.7));
      cityLit = max(knob * 0.7, rim * 0.22);
      cityLitColor = mint;
    } else {
      // The sides: plain metal with the language's color as a stripe, and a row of small status lights.
      float wallWidth = facing.x > 0.5 ? vCitySize.z : vCitySize.x;
      float across = ((facing.x > 0.5 ? vCityLocal.z : vCityLocal.x) + 0.5) * wallWidth;
      float stripe = cityBetween(0.32, 0.52, heightAt, pixelUp / vCitySize.y);
      float lamp = cityBelow(0.06, length(vec2(abs(fract(across / 0.32) - 0.5) * 0.32, above - vCitySize.y * 0.76)), max(pixelAcross, pixelUp));
      lamp *= step(0.45, cityHash(vec2(floor(across / 0.32), vCitySeed * 13.0))) * (1.0 - smoothstep(0.3, 0.7, fwidth(across / 0.32)));
      diffuseColor.rgb = mix(mix(cabinet * mix(0.7, 1.05, heightAt), cityPaint * 0.9, stripe), mint, lamp);
      cityLit = max(stripe * 0.12, lamp * 0.8);
      cityLitColor = mix(cityPaint, mint, lamp);
    }
  } else if (facing.y < 0.5) {
    // ---- A wall ----
    // Gentle shading from a darker base to a brighter top, plus a soft
    // shadow where the building meets the ground.
    diffuseColor.rgb *= mix(0.66, 1.05, heightAt) * mix(0.72, 1.0, smoothstep(0.0, 0.8, above));

    // Fit a whole number of window columns and floors to this wall.
    float wallWidth = facing.x > 0.5 ? vCitySize.z : vCitySize.x;
    float across = ((facing.x > 0.5 ? vCityLocal.z : vCityLocal.x) + 0.5) * wallWidth;
    float columns = max(1.0, floor(wallWidth / 0.9));
    float usable = vCitySize.y - 0.8;      // leave a plain band at the bottom and top
    float floors = floor(usable / 1.1);

    if (floors >= 1.0) {
      vec2 cell = vec2(across / wallWidth * columns, (above - 0.45) / usable * floors);
      vec2 cellId = floor(cell);
      vec2 inCell = fract(cell);
      // How much of a cell one pixel covers. Far away, cells are smaller than
      // pixels, so fade the pattern into its average instead of letting it shimmer.
      vec2 pixel = vec2(pixelAcross / wallWidth * columns, pixelUp / usable * floors);
      float detail = 1.0 - smoothstep(0.16, 0.45, max(pixel.x, pixel.y));
      vec2 inside = vec2(cityBetween(0.2, 0.8, inCell.x, pixel.x), cityBetween(0.24, 0.76, inCell.y, pixel.y));
      float onWall = cityBetween(0.0, floors, cell.y, pixel.y);
      float window = inside.x * inside.y * onWall;

      float seed = vCitySeed * 57.0 + (facing.x > 0.5 ? 31.0 : 0.0);
      float roll = cityHash(cellId + seed);
      // About one window in six changes now and then. It fades over a few
      // seconds, so the city feels alive without flickering.
      float restless = step(0.84, cityHash(cellId + seed + 3.3));
      float phase = uTime * 0.07 + roll * 9.0;
      float before = step(0.7, cityHash(cellId + seed + restless * (floor(phase) - 1.0) * 0.37));
      float after = step(0.7, cityHash(cellId + seed + restless * floor(phase) * 0.37));
      float on = mix(before, after, smoothstep(0.0, 0.22, fract(phase)));

      cityLit = mix(0.07, window * on, detail);
      diffuseColor.rgb *= mix(0.84, mix(1.0, 0.45, window), detail);
      // Most lights are warm. A few are the cool blue of a screen.
      cityLitColor = mix(cityLitColor, vec3(0.66, 0.82, 1.0), step(0.9, roll));
    }

    if (cityIs(3.0)) {
      // ---- A building site (tests): a tower that is only half built ----
      // The lower floors have their walls, in the language's color, with scaffolding up them.
      // The top floors are still a bare steel frame you can see through. A hoist runs up the
      // front, red beacons blink on the top corners, and now and then a welder is at work.
      vec3 scaffold = vec3(0.98, 0.7, 0.02); // the same yellow as the cranes, the fences and the legend
      vec3 steel = vec3(0.6, 0.65, 0.74);
      float below = vCitySize.y - above;                  // city units down from the roof
      float levels = floor(vCitySize.y / CITY_SITE_FLOOR);
      float openFrom = vCitySize.y - citySiteOpenLevels(vCitySize.y) * CITY_SITE_FLOOR;
      float inFrame = 1.0 - cityBelow(openFrom, above, pixelUp); // 1 in the bare frame, 0 where the walls are up
      // Steel columns stand at both ends of the wall and evenly between. Beams hang at every floor, counted from the roof.
      float bays = max(1.0, floor(wallWidth / 1.6 + 0.5));
      float bay = wallWidth / bays;
      float toPole = abs(fract(across / bay + 0.5) - 0.5) * bay;
      float toBeam = abs(fract(below / CITY_SITE_FLOOR + 0.5) - 0.5) * CITY_SITE_FLOOR;
      vec2 joint = vec2(floor(across / bay + 0.5), floor(below / CITY_SITE_FLOOR + 0.5)); // the nearest column and beam
      float side = vCitySeed * 23.0 + (facing.x > 0.5 ? 5.0 : 0.0) + (dot(vCityNormal, vec3(1.0)) > 0.0 ? 0.0 : 11.0);
      vec2 grid = vec2(across / bay, below / CITY_SITE_FLOOR);
      vec2 gridPixel = vec2(pixelAcross / bay, pixelUp / CITY_SITE_FLOOR);
      // Far away, whatever differs from one panel to the next is smaller than a pixel. It fades out before it can shimmer.
      float sharp = 1.0 - smoothstep(0.2, 0.55, max(gridPixel.x, gridPixel.y));

      // The finished part: dull, unlit walls. The color still says which language the test is in.
      float gray = dot(cityPaint, vec3(0.3, 0.6, 0.1));
      vec3 wall = mix(cityPaint, vec3(gray), 0.15) * mix(0.72, 1.0, heightAt);
      // A pale tarp hangs over some of the scaffolding.
      vec2 panel = floor(grid);
      float tarp = step(0.82, cityHash(panel + side + 2.0)) * sharp * (1.0 - smoothstep(0.0, 0.12, 0.2 - min(toPole, toBeam)));
      wall = mix(wall, vec3(0.5, 0.55, 0.62), tarp * 0.75);
      // Scaffolding: thin poles and planks, an accent and not a coat of paint.
      float scaffolding = cityGrid(grid, 0.05 / vec2(bay, CITY_SITE_FLOOR), gridPixel);

      // The bare frame: thicker girders, and a diagonal brace across about a third of the bays.
      float girder = cityGrid(grid, 0.105 / vec2(bay, CITY_SITE_FLOOR), gridPixel);
      vec2 inBay = fract(grid);
      float lean = cityHash(panel + side) > 0.5 ? inBay.x : 1.0 - inBay.x;
      float toBrace = abs(lean - inBay.y) * min(bay, CITY_SITE_FLOOR) * 0.7;
      float brace = step(0.8, cityHash(panel + side + 7.0)) * cityBetween(-0.055, 0.055, toBrace, max(pixelAcross, pixelUp)) * sharp;
      float frameBar = max(girder, brace);
      // Between the girders there is nothing: you see through to the far side. Far away the gaps are smaller
      // than a pixel and close up into a haze, a few pixels at a time.
      cityCover = 1.0 - inFrame * (1.0 - frameBar) * sharp;
      if (!gl_FrontFacing) cityCover *= inFrame; // below the frame there is no inside to see
      if (cityCover < 0.1) discard;

      vec3 frameColor = mix(CITY_SITE_HAZE, steel * mix(0.55, 0.95, heightAt), max(frameBar, sharp));
      diffuseColor.rgb = mix(mix(wall, scaffold, scaffolding * 0.92), frameColor, inFrame);
      cityLit = mix(scaffolding * 0.34, 0.1, inFrame);
      cityLitColor = mix(scaffold, steel, inFrame);

      // A welder at one joint of the frame at a time: a small blue-white glow that swells and fades.
      float shift = uTime * 0.22 + vCitySeed * 7.0;
      float chosen = step(0.9, cityHash(joint + side + floor(shift) * 1.7));
      float atJoint = 1.0 - smoothstep(0.1, 0.24, length(vec2(toPole, toBeam)));
      float pulse = sin(3.14159 * fract(shift));
      float weld = inFrame * chosen * atJoint * pulse * pulse * sharp;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.92, 1.0), weld);
      cityLit = max(cityLit, weld * 1.5);
      cityLitColor = mix(cityLitColor, vec3(0.62, 0.84, 1.0), step(0.02, weld));

      // The hoist: a rail up the middle of the front wall, and a cage that rides it up and down.
      if (facing.z > 0.5 && vCityNormal.z > 0.0 && levels >= 3.0 && wallWidth > 1.5) {
        float fromRail = abs(across - wallWidth * 0.5);
        float rail = cityBetween(0.135, 0.205, fromRail, pixelAcross) * cityBetween(0.56, vCitySize.y - 0.2, above, pixelUp) * sharp;
        float ride = abs(fract(uTime * 0.045 + vCitySeed * 3.0) * 2.0 - 1.0);   // up, then down again
        ride = ride * ride * (3.0 - 2.0 * ride);                                  // easing at both ends
        float cageAt = mix(0.85, vCitySize.y - 0.6, ride);
        float cage = cityBetween(-0.21, 0.21, fromRail, pixelAcross) * cityBetween(-0.27, 0.27, above - cageAt, pixelUp);
        float lamp = cage * cityBetween(-0.06, 0.06, above - cageAt - 0.12, pixelUp) * cityBetween(-0.1, 0.1, fromRail, pixelAcross);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.22, 0.26), rail);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(scaffold, vec3(1.0, 0.97, 0.85), lamp), cage);
        cityLit = mix(cityLit, mix(0.5, 1.3, lamp), cage);
        cityLitColor = mix(cityLitColor, mix(scaffold, vec3(1.0, 0.95, 0.8), lamp), cage);
      }

      // A red warning light on each top corner, slowly breathing.
      float corner = cityBelow(0.18, min(across, wallWidth - across), pixelAcross) * cityBelow(0.18, below, pixelUp);
      float breath = 0.35 + 0.65 * smoothstep(-0.2, 0.9, sin(uTime * 1.9 + vCitySeed * 31.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.16, 0.12), corner);
      cityLit = mix(cityLit, breath * 1.5, corner);
      cityLitColor = mix(cityLitColor, vec3(1.0, 0.2, 0.14), corner);

      // Yellow and black stripes around the bottom.
      float base = cityBelow(0.53, above, pixelUp);
      float slant = (across + above) / 0.5;
      float stripe = cityRepeat(0.5, 1.0, slant, fwidth(slant));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.04), vec3(1.0, 0.8, 0.05), stripe), base);
      cityLit = mix(cityLit, stripe * 0.28, base);
      cityLitColor = mix(cityLitColor, vec3(1.0, 0.8, 0.05), base);

      // The far side of the frame, seen from inside, is a little darker than the near side.
      if (!gl_FrontFacing) {
        diffuseColor.rgb *= 0.6;
        cityLit *= 0.5;
      }
    } else if (cityIs(4.0)) {
      // ---- A mural (styles): the whole wall is bold blocks of paint ----
      float columnCount = max(2.0, floor(wallWidth / 1.5));
      float rowCount = max(2.0, floor(vCitySize.y / 1.9));
      vec2 block = vec2(across / wallWidth * columnCount, heightAt * rowCount);
      float side = vCitySeed * 41.0 + (facing.x > 0.5 ? 7.0 : 0.0);
      // Looked at along the wall, the blocks are narrower than a pixel. So each pixel is the average of four
      // points inside it, and from very far away the wall fades into one even tone.
      vec2 right = dFdx(block);
      vec2 up = dFdy(block);
      vec2 last = vec2(columnCount, rowCount) - 0.001;
      vec4 painted = 0.25 * (
        cityMuralAt(clamp(block + right * 0.125 + up * 0.375, vec2(0.0), last), side, cityPaint)
        + cityMuralAt(clamp(block - right * 0.125 - up * 0.375, vec2(0.0), last), side, cityPaint)
        + cityMuralAt(clamp(block + right * 0.375 - up * 0.125, vec2(0.0), last), side, cityPaint)
        + cityMuralAt(clamp(block - right * 0.375 + up * 0.125, vec2(0.0), last), side, cityPaint));
      painted = mix(painted, vec4(cityPaint * 0.34 + vec3(0.528, 0.426, 0.358), 0.93), smoothstep(0.7, 1.6, max(abs(right.x) + abs(up.x), abs(right.y) + abs(up.y))));
      vec3 mural = painted.rgb;
      float ink = painted.a;
      diffuseColor.rgb = mural * mix(0.12, 1.0, ink) * mix(0.78, 1.04, heightAt);
      cityLit = 0.2 * ink;
      cityLitColor = mural;
    } else if (cityIs(5.0) || cityIs(6.0)) {
      // ---- Utilities and workshops: a painted band near the top, like the livery of a works building ----
      vec3 trim = cityIs(5.0) ? vec3(0.22, 0.74, 0.97) : vec3(0.98, 0.45, 0.09);
      float band = cityBetween(vCitySize.y - 0.6, vCitySize.y - 0.28, above, pixelUp);
      diffuseColor.rgb = mix(diffuseColor.rgb, trim, band);
      cityLit = max(cityLit * (1.0 - band), band * 0.35);
      cityLitColor = mix(cityLitColor, trim, band);
      if (cityIs(6.0) && vCityNormal.z > 0.5) {
        // A workshop has a wide roller door on its front: steel slats with an orange frame.
        float doorHalf = min(wallWidth * 0.34, 1.1);
        float doorTop = min(vCitySize.y * 0.55, 1.7);
        float fromMiddle = abs(across - wallWidth * 0.5);
        float door = cityBelow(doorHalf, fromMiddle, pixelAcross) * cityBelow(doorTop, above, pixelUp);
        float frame = door * (1.0 - cityBelow(doorHalf - 0.09, fromMiddle, pixelAcross) * cityBelow(doorTop - 0.09, above, pixelUp));
        float slats = mix(0.7, 1.0, cityRepeat(0.5, 1.0, above / 0.16, pixelUp / 0.16));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.42, 0.46, 0.53) * slats, trim, frame), door);
        cityLit = mix(cityLit, frame * 0.3, door);
        cityLitColor = mix(cityLitColor, trim, door);
      }
    } else if (cityIs(9.0)) {
      // ---- A show home (examples, demos, templates): pale walls in a white frame, like a model of a building ----
      vec3 white = vec3(0.96, 0.97, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, white * mix(0.72, 1.0, heightAt), 0.5);
      float fromCorner = min(across, wallWidth - across);
      float post = cityBelow(0.155, fromCorner, pixelAcross);
      float rail = max(cityBelow(0.175, above, pixelUp), cityBelow(0.225, vCitySize.y - above, pixelUp));
      float framed = max(post, rail);
      diffuseColor.rgb = mix(diffuseColor.rgb, white, framed);
      cityLit = max(cityLit * (1.0 - framed), framed * 0.22);
      cityLitColor = mix(cityLitColor, white, framed);
    }

    // A thin bright line along the top edge of the wall.
    diffuseColor.rgb *= 1.0 + 0.25 * cityBelow(0.17, vCitySize.y - above, pixelUp);
  } else if (vCityNormal.y > 0.5) {
    // ---- The roof: darker, with a lighter rim of even width ----
    vec2 fromEdge = (0.5 - abs(vCityLocal.xz)) * vCitySize.xz;
    float rim = cityBelow(0.23, min(fromEdge.x, fromEdge.y), pixelFlat);
    diffuseColor.rgb *= mix(0.74, 1.12, rim);
    // Each kind of building has a rim in its own color, so it can be told apart from above.
    vec3 rimPaint = cityIs(3.0) ? vec3(0.98, 0.7, 0.02) : cityIs(4.0) ? vec3(1.0, 0.24, 0.58) : cityIs(5.0) ? vec3(0.22, 0.74, 0.97) : cityIs(9.0) ? vec3(0.96, 0.97, 1.0) : vec3(0.98, 0.45, 0.09);
    float special = max(step(2.5, vCityKind) * step(vCityKind, 6.5), cityIs(9.0) ? 1.0 : 0.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, rimPaint, rim * special);
    cityLit = rim * special * 0.3;
    cityLitColor = rimPaint;
    if (cityIs(3.0)) {
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.33, 0.36), (1.0 - rim) * 0.6); // bare concrete
      if (citySiteOpenLevels(vCitySize.y) > 0.0) {
        // No roof yet: only the top of the steel frame, a grid of beams you can look down through.
        vec2 roofBays = max(vec2(1.0), floor(vCitySize.xz / 1.6 + 0.5));
        vec2 at = (vCityLocal.xz + 0.5) * roofBays;
        vec2 toUnits = roofBays / vCitySize.xz;
        vec2 gridPixel = cityPixel.xz * toUnits;
        float beam = cityGrid(at, 0.105 * toUnits, gridPixel);
        float sharp = 1.0 - smoothstep(0.2, 0.55, max(gridPixel.x, gridPixel.y));
        cityCover = 1.0 - (1.0 - beam) * sharp;
        if (cityCover < 0.1) discard;
        vec3 steel = vec3(0.6, 0.65, 0.74);
        diffuseColor.rgb = mix(mix(CITY_SITE_HAZE, steel, max(beam, sharp)), rimPaint, rim * 0.85);
        cityLit = rim * 0.3;
        if (!gl_FrontFacing) diffuseColor.rgb *= 0.6;
      }
    }
    if (cityIs(9.0)) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.82, 0.88), (1.0 - rim) * 0.55); // a pale roof
  } else {
    // ---- The top finished floor of a building site: bare concrete, a little darker along the edge ----
    vec2 fromEdge = (0.5 - abs(vCityLocal.xz)) * vCitySize.xz;
    diffuseColor.rgb = vec3(0.2, 0.21, 0.25) * mix(0.7, 1.0, smoothstep(0.0, 1.2, min(fromEdge.x, fromEdge.y)));
  }

  // Buildings hidden by the language filter turn dark gray and switch their lights off.
  float gray = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(gray) * 0.3 + vec3(0.012, 0.016, 0.03), vCityDim);
  cityLit *= 1.0 - vCityDim;
  diffuseColor.a = cityCover;
}
`

const LOOK_FRAGMENT_GLOW = /* glsl */ `
totalEmissiveRadiance += cityLitColor * cityLit * 1.6;
`

export type BuildingMaterials = {
  /** `material.userData.filterTime.value` is set to the city clock when the language filter changes. */
  material: MeshStandardMaterial
  depthMaterial: MeshDepthMaterial
}

export function createBuildingMaterials(citySize: number): BuildingMaterials {
  // Far in the past, so the first frame shows the filter fully applied.
  const filterTime = { value: -1e6 }
  const uniforms = { uTime: cityTime, uCitySize: { value: citySize }, uFilterTime: filterTime }

  // Both sides, for the open steel frames of the building sites. The shader throws away every other back face at once.
  const material = new MeshStandardMaterial({ roughness: 0.62, metalness: 0.04, side: DoubleSide })
  // An open steel frame covers part of a pixel, not all or nothing of it. This needs a canvas without see-through parts (see App.tsx).
  material.alphaToCoverage = true
  material.userData.filterTime = filterTime
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SHAPE_VERTEX_HEAD}${LOOK_VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SHAPE_VERTEX_BODY}${LOOK_VERTEX_BODY}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${LOOK_FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${LOOK_FRAGMENT_COLOR}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${LOOK_FRAGMENT_GLOW}`)
  }
  // Tells Three.js this is not the plain standard material, so it gets its own compiled shader.
  material.customProgramCacheKey = () => 'city-building-14'

  // Shadows are drawn with a separate, simpler material. It needs the same
  // rise and sink, or shadows would not match the buildings casting them.
  const depthMaterial = new MeshDepthMaterial()
  depthMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n#define CITY_SHADOW\n${SHAPE_VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SHAPE_VERTEX_BODY}`)
  }
  depthMaterial.customProgramCacheKey = () => 'city-building-depth-3'

  return { material, depthMaterial }
}
