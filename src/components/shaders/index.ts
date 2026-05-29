import { FRAGMENT_SHADER as dotsOcean } from "./dotsOcean";
import { FRAGMENT_SHADER as dotsWavy } from "./dotsWavy";
import { FRAGMENT_SHADER as dotsMountains } from "./dotsMountains";
import { FRAGMENT_SHADER as dotsStanding } from "./dotsStanding";
import { FRAGMENT_SHADER as dotsPulse } from "./dotsPulse";
import { FRAGMENT_SHADER as dotsTerrain } from "./dotsTerrain";
import { FRAGMENT_SHADER as dotsHelix } from "./dotsHelix";
import { FRAGMENT_SHADER as dotsBreathe } from "./dotsBreathe";
import { FRAGMENT_SHADER as heartbeat } from "./heartbeat";
import { FRAGMENT_SHADER as glitch } from "./glitch";
import { FRAGMENT_SHADER as dotsEruption } from "./dotsEruption";
import { FRAGMENT_SHADER as dotsRipsaw } from "./dotsRipsaw";
import { FRAGMENT_SHADER as dotsCascade } from "./dotsCascade";
import { FRAGMENT_SHADER as dotsShockwave } from "./dotsShockwave";
import { FRAGMENT_SHADER as dotsDNA } from "./dotsDNA";
import { FRAGMENT_SHADER as dotsPixelCross } from "./dotsPixelCross";
import { FRAGMENT_SHADER as dotsCrystal } from "./dotsCrystal";
import { FRAGMENT_SHADER as dotsNeonGrid } from "./dotsNeonGrid";
import { FRAGMENT_SHADER as dotsTowers } from "./dotsTowers";
import { FRAGMENT_SHADER as dotsNeonLines } from "./dotsNeonLines";
import { FRAGMENT_SHADER as dotsWires } from "./dotsWires";
import { FRAGMENT_SHADER as dotsVortex } from "./dotsVortex";
import { FRAGMENT_SHADER as dotsEqualizer } from "./dotsEqualizer";
import { FRAGMENT_SHADER as dotsFibers } from "./dotsFibers";
import { FRAGMENT_SHADER as dotsHexGrid } from "./dotsHexGrid";
import { FRAGMENT_SHADER as dotsNeural } from "./dotsNeural";
import { FRAGMENT_SHADER as dotsPinArt } from "./dotsPinArt";
import { FRAGMENT_SHADER as dotsCorridor } from "./dotsCorridor";
import { FRAGMENT_SHADER as dotsStarburst } from "./dotsStarburst";
import { FRAGMENT_SHADER as dotsHourglass } from "./dotsHourglass";
import { FRAGMENT_SHADER as dotsChipLayers } from "./dotsChipLayers";
import { FRAGMENT_SHADER as dotsGallery } from "./dotsGallery";
import { FRAGMENT_SHADER as dotsHologram } from "./dotsHologram";
import { FRAGMENT_SHADER as dotsCellular } from "./dotsCellular";
import { FRAGMENT_SHADER as dotsIceCubes } from "./dotsIceCubes";
import { FRAGMENT_SHADER as dotsFlow } from "./dotsFlow";
import { FRAGMENT_SHADER as dotsPlasma } from "./dotsPlasma";
import { FRAGMENT_SHADER as dotsSnake } from "./dotsSnake";
import { FRAGMENT_SHADER as dotsRipple } from "./dotsRipple";
import { FRAGMENT_SHADER as dotsMatrix } from "./dotsMatrix";
import { FRAGMENT_SHADER as dotsChecker } from "./dotsChecker";
import { FRAGMENT_SHADER as dotsSpiral } from "./dotsSpiral";
import { FRAGMENT_SHADER as dotsWave } from "./dotsWave";
import { FRAGMENT_SHADER as dotsPulsar } from "./dotsPulsar";
import { FRAGMENT_SHADER as dotsConway } from "./dotsConway";
import { FRAGMENT_SHADER as dotsLightning } from "./dotsLightning";
import { FRAGMENT_SHADER as dotsRadar } from "./dotsRadar";
import { FRAGMENT_SHADER as dotsHexFlat } from "./dotsHexFlat";
import { FRAGMENT_SHADER as dotsOrbit } from "./dotsOrbit";
import { FRAGMENT_SHADER as dotsMagnetic } from "./dotsMagnetic";
import { FRAGMENT_SHADER as dotsAudio } from "./dotsAudio";
import { FRAGMENT_SHADER as dotsDroplets } from "./dotsDroplets";
import { FRAGMENT_SHADER as dotsDiamond } from "./dotsDiamond";
import { FRAGMENT_SHADER as dotsCrosshatch } from "./dotsCrosshatch";
import { FRAGMENT_SHADER as dotsHeartFlat } from "./dotsHeartFlat";

export type ShaderEntry = {
  name: string;
  group: string;
  shader: string;
};

export const SHADERS: ShaderEntry[] = [
  { name: "Ocean", group: "Dots 3D", shader: dotsOcean },
  { name: "Wavy", group: "Dots 3D", shader: dotsWavy },
  { name: "Mountains", group: "Dots 3D", shader: dotsMountains },
  { name: "Standing", group: "Dots 3D", shader: dotsStanding },
  { name: "Pulse", group: "Dots 3D", shader: dotsPulse },
  { name: "Terrain", group: "Dots 3D", shader: dotsTerrain },
  { name: "Helix", group: "Dots 3D", shader: dotsHelix },
  { name: "Breathe", group: "Dots 3D", shader: dotsBreathe },
  { name: "Heartbeat", group: "Dots 3D", shader: heartbeat },
  { name: "Glitch", group: "Dots 3D", shader: glitch },
  { name: "Eruption", group: "Dots 3D", shader: dotsEruption },
  { name: "Ripsaw", group: "Dots 3D", shader: dotsRipsaw },
  { name: "Cascade", group: "Dots 3D", shader: dotsCascade },
  { name: "Shockwave", group: "Dots 3D", shader: dotsShockwave },
  { name: "DNA", group: "Dots 3D", shader: dotsDNA },
  { name: "Pixel Cross", group: "Dots 3D", shader: dotsPixelCross },
  { name: "Crystal", group: "Dots 3D", shader: dotsCrystal },
  { name: "Neon Grid", group: "Dots 3D", shader: dotsNeonGrid },
  { name: "Towers", group: "Dots 3D", shader: dotsTowers },
  { name: "Neon Lines", group: "Dots 3D", shader: dotsNeonLines },
  { name: "Wires", group: "Dots 3D", shader: dotsWires },
  { name: "Vortex", group: "Dots 3D", shader: dotsVortex },
  { name: "Equalizer", group: "Dots 3D", shader: dotsEqualizer },
  { name: "Fibers", group: "Dots 3D", shader: dotsFibers },
  { name: "Hex Grid", group: "Dots 3D", shader: dotsHexGrid },
  { name: "Neural", group: "Dots 3D", shader: dotsNeural },
  { name: "Pin Art", group: "Dots 3D", shader: dotsPinArt },
  { name: "Corridor", group: "Dots 3D", shader: dotsCorridor },
  { name: "Starburst", group: "Dots 3D", shader: dotsStarburst },
  { name: "Hourglass", group: "Dots 3D", shader: dotsHourglass },
  { name: "Chip Layers", group: "Dots 3D", shader: dotsChipLayers },
  { name: "Gallery", group: "Dots 3D", shader: dotsGallery },
  { name: "Hologram", group: "Dots 3D", shader: dotsHologram },
  { name: "Cellular", group: "Dots 3D", shader: dotsCellular },
  { name: "Ice Cubes", group: "Dots 3D", shader: dotsIceCubes },
  { name: "Flow", group: "Dots Flat", shader: dotsFlow },
  { name: "Plasma Dots", group: "Dots Flat", shader: dotsPlasma },
  { name: "Snake", group: "Dots Flat", shader: dotsSnake },
  { name: "Ripple", group: "Dots Flat", shader: dotsRipple },
  { name: "Matrix", group: "Dots Flat", shader: dotsMatrix },
  { name: "Checker", group: "Dots Flat", shader: dotsChecker },
  { name: "Spiral", group: "Dots Flat", shader: dotsSpiral },
  { name: "Wave", group: "Dots Flat", shader: dotsWave },
  { name: "Pulsar", group: "Dots Flat", shader: dotsPulsar },
  { name: "Conway", group: "Dots Flat", shader: dotsConway },
  { name: "Lightning", group: "Dots Flat", shader: dotsLightning },
  { name: "Radar", group: "Dots Flat", shader: dotsRadar },
  { name: "Hex Flat", group: "Dots Flat", shader: dotsHexFlat },
  { name: "Orbit", group: "Dots Flat", shader: dotsOrbit },
  { name: "Magnetic", group: "Dots Flat", shader: dotsMagnetic },
  { name: "Audio", group: "Dots Flat", shader: dotsAudio },
  { name: "Droplets", group: "Dots Flat", shader: dotsDroplets },
  { name: "Diamond", group: "Dots Flat", shader: dotsDiamond },
  { name: "Crosshatch", group: "Dots Flat", shader: dotsCrosshatch },
  { name: "Heart", group: "Dots Flat", shader: dotsHeartFlat },
];
