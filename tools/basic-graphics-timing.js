// Timing edits relative to 6c315719 after all earlier reviewed changes.
// The old digest covers the full record. No value is taken from the image being tested.
const assert = require('node:assert/strict');
const graphics = {
  'draw-compass-moves': {
    before: '1e13666f21392ac8650e0fcb0acc5b38f30e73d59cbbbea0778f90f664e14817',
    edits: [
      ['frames', 980, 979],
    ],
  },
  'draw-variable-distances': {
    before: '3ba7ed32a45c474e04df0f8fc5498aea4132f0379b3c8e924280c7a38b0f7271',
    edits: [
      ['frames', 1139, 1138],
    ],
  },
  'gfx-circle': {
    before: '110acdd389c8024339f190dd6668fa981b329f5e5bee35d656c06f0adea97a77',
    edits: [
      ['frames', 8558, 8545],
    ],
  },
  'gfx-clip': {
    before: '03566cf33bc8aff625a61a51e6c91dfa99009e83e8753ef7e9e327a4390198dc',
    edits: [
      ['frames', 4912, 4907],
    ],
  },
  'gfx-color': {
    before: 'd0b13f1fec7464fe27d70efde262bfdcb4266769a6c144feef1df2afd501c2da',
    edits: [
      ['frames', 9326, 9327],
    ],
  },
  'gfx-draw': {
    before: '0351c33f0bf31df72386595f2b35c335102f31f83e81a4a07fc8160a4039167c',
    edits: [
      ['frames', 8560, 8563],
    ],
  },
  'gfx-errors': {
    before: '8005b00040af523e6ae164a1180f20da96fcc7e4219d6faa2e471a50eee3de5e',
    edits: [
      ['frames', 6109, 6108],
    ],
  },
  'gfx-getput': {
    before: '346355d77f3a6dd7329ead920ac651f6498d3884296d0481dbde8707a60831f5',
    edits: [
      ['frames', 8771, 8740],
    ],
  },
  'gfx-line': {
    before: 'ec40b486ee74755157b86bf8c183954ee00ec52b5a8a80d31fe5a008f5140125',
    edits: [
      ['frames', 11080, 11069],
    ],
  },
  'gfx-paint': {
    before: 'b05f1c567a962448855b4c6ed1a898840fb4ccf4a39eaf940d6eccb77d1c3b02',
    edits: [
      ['frames', 10993, 10979],
    ],
  },
  'gfx-pcopy': {
    before: '4d56f429ad8b383c33aba564f0e214094839b10246819e31fd433640a346ed12',
    edits: [
      ['frames', 4126, 4124],
    ],
  },
  'gfx-text-return': {
    before: 'bb1b6e007d41f16d0bae92df930ef349718ed396015bbc1c2143fe16243e85a3',
    edits: [
      ['flags.0.frame', 3930, 3925],
      ['flags.1.frame', 3930, 3925],
      ['frames', 4578, 4572],
      ['clears.0.frame', 3930, 3925],
      ['clears.1.frame', 3971, 3966],
    ],
  },
  'paint-iso-39': {
    before: '2964f3db6cdf79a27c863fb5816c628c22faec9e0bfba21a5ae092b88d46423e',
    edits: [
      ['transcript.10', 'FIELDS 786', 'FIELDS 785'],
      ['frames', 2153, 2114],
    ],
  },
  'paint-iso-40': {
    before: '263bd08418ce003bfb4e22f60b63a10517683b8fd030a9c27d8bd4a48fa99d23',
    edits: [
      ['transcript.10', 'FIELDS 828', 'FIELDS 827'],
      ['frames', 2195, 2156],
    ],
  },
  'paint-iso-comb': {
    before: '2adacf47e3312f2791908bba45d29f4d1b3dd89e4024c6afd88b860895ee9d9c',
    edits: [
      ['transcript.13', 'FIELDS 101', 'FIELDS 105'],
      ['frames', 2341, 2279],
    ],
  },
  'paint-iso-one': {
    before: 'a5e6a4321b61b3ba4e7e506657727f1b21bae703b1d559f28be643893f572351',
    edits: [
      ['frames', 2117, 2112],
    ],
  },
  'paint-time-box': {
    before: '1eae489ad0e5ad910621e1638fea1816ecf918c658fbc2b59b4769dc7a15bb7e',
    edits: [
      ['transcript.35', 'T 257', 'T 241'],
      ['frames', 4613, 4597],
      ['shots.0.sha256',
        'a8959b596d073910f6376d63f03e182e54480c8cd270221a6489d81ffe624469',
        '75eb6b7bffd41b8436850fc655b40374a7091088468d173867d07e05f0bbcbf3'],
      ['shots.1.sha256',
        '0231cea340034cfe06b121802db70daf2bf850ef8697e6ef4c15c64ebe3f07cf',
        '707bc8be1a7c1c9081a3d0a33da525a3a398760af5fa2a19e15cbdf03a801d14'],
    ],
  },
  'paint-time-circle': {
    before: 'd28dbb609074911d91f2e62cf84b5e3814c570473666937c9cb1857187be977f',
    edits: [
      ['transcript.33', 'T 274', 'T 267'],
      ['transcript.38', 'T 214', 'T 212'],
      ['frames', 4232, 4224],
      ['shots.0.sha256',
        '803ee5b892cc35d58671c14803a55f1b2656c7a5ec1c649b6509f82f4d391377',
        '00fff594351cc965c5831330a34cf14fdccae136fd06c82ef598a5fd940e4674'],
      ['shots.1.sha256',
        'e374f817e959db0b41cce8af6ad5dde94b7b9974cc2e9d30b05b2dbdcb55dccc',
        'd2474086c19f5d1aa95fedec3f173e03945a22f337b5f54527eecc2af061db0f'],
    ],
  },
  'paint-time-comb': {
    before: 'f2b4a7f809fee9be21e98e63ac1d02e80eb564a433ffa604b00b859bfdba9595',
    edits: [
      ['transcript.43', 'T 1126', 'T 1057'],
      ['transcript.48', 'T 830', 'T 826'],
      ['frames', 7894, 7820],
      ['shots.0.sha256',
        '234d93034c0d1671d112a48451bb4f041ba2f9127196a94bcd390eab9786fbd9',
        '16f585adbe0389b48fd4d3ca34050e98370e23d9cf99af661c5577e07ff27abe'],
      ['shots.1.sha256',
        '46774476d6a7ab3de20884d879a9614248546c90e6f5ad951b2cc4a63f2dc024',
        '8e53abfb04b015a960d88a669e5d70d963a1c7d8a1cd669973d185adacbfce84'],
    ],
  },
  'paint-time-lowstack': {
    before: 'bdec2bf051ab6a943d8556d5d2390798a455bbf7b8bfa9ff45502e7ca191f167',
    edits: [
      ['transcript.34', 'T 1821', 'T 1820'],
      ['frames', 14765, 14764],
      ['shots.1.sha256',
        'f717e18138fabdd8dae3c8e34f5d0b8e7189c6262b92614871b7a3970cdb6e29',
        '8cb636855cc6c352011e1ce03aadf979b2f468317581e6399ff8d2a6c9690cd8'],
    ],
  },
  'paint-time-one': {
    before: '1d5d91b2112e6e79aef0b9606caea9c025cbfe2682744bbc8662564dc9998fac',
    edits: [
      ['transcript.33', 'T 265', 'T 259'],
      ['frames', 4674, 4670],
      ['shots.0.sha256',
        'c774b0b00fd7f87542587f90b4976b19e2ca4c35bed09555cf45a7eca9b70524',
        'c9cade2278fb024f638e54550f4b9ff61760ad1f5eb896ee39988d5d9329e92c'],
      ['shots.1.sha256',
        '777c3090c8d6fc872a41b57cc91a9b5c0e8d01ef66fa02a7579b1f8125cb2a24',
        '32aa9d027a8a86664fcbfe975e0b0cdd470d91b4cc4fdd719dfc6fdfedf05b7e'],
    ],
  },
  'pmode1-screen1-marks': {
    before: 'c3ac22e22752e31b467adc2c7165cdc3b631951f8d937266c0cc8032ee5b25a8',
    edits: [
      ['frames', 2155, 2154],
    ],
  },
  'pmode4-screen0-marks': {
    before: '63187a0c108d0d8c86e02202b45f0a6cf14f81589b3da402fd2a7addf7fa9b1e',
    edits: [
      ['frames', 2153, 2152],
    ],
  },
  'pmode4-screen1-marks': {
    before: '77ec8d43fbcc809f76463a76e301a5a64a938576b262382faa5cab7ce84febb9',
    edits: [
      ['frames', 2153, 2152],
    ],
  },
  'put-pattern-no-g': {
    before: 'a5bd324da4ff89841ae25ca57cd628009552602d892ea8874d4ad22ae15227ae',
    edits: [
      ['frames', 2097, 2096],
    ],
  },
  'put-pattern-not': {
    before: '2adb8b459859d3bf67a79e52911616de5955fe3f42be61c169a89af62e09ac89',
    edits: [
      ['frames', 2136, 2135],
    ],
  },
  'put-pattern-preset': {
    before: '83f2620cb7fc64b0c390776322fb9050e9004cf4b7f403717b38ec406881b4c9',
    edits: [
      ['frames', 2155, 2154],
    ],
  },
  'time-gfx-c-arc': {
    before: '16b24e8c24cb6110b41a8bdf359e424c603a7fd93f96803653bac275605f75e3',
    edits: [
      ['transcript.3', ' 428', ' 432'],
      ['transcript.4', ' 693', ' 686'],
      ['transcript.5', ' 1235', ' 1195'],
      ...Array.from({ length: 27 }, (_, i) => ['flags.' + i + '.frame', 4680, 4637]),
      ['frames', 4689, 4646],
      ['clears.0.frame', 4680, 4637],
    ],
  },
  'time-gfx-c-ratio': {
    before: '76d12378fb2eb995aa3ac9239a1728a9a240c000e98bf185cda11e341d8723b9',
    edits: [
      ['transcript.1', ' 1086', ' 1028'],
      ['transcript.2', ' 1220', ' 1180'],
      ['transcript.3', ' 1466', ' 1216'],
      ...Array.from({ length: 15 }, (_, i) => ['flags.' + i + '.frame', 6002, 5654]),
      ['frames', 6011, 5662],
      ['clears.0.frame', 6002, 5654],
    ],
  },
  'time-gfx-c': {
    before: '792058d20cde2a69c658289cc51c87a04c80286a900c4371029a872e91221a9c',
    edits: [
      ['transcript.0', ' 690', ' 652'],
      ['transcript.1', ' 1033', ' 1003'],
      ['transcript.2', ' 1810', ' 1058'],
      ['flags.0.frame', 5682, 4860],
      ['flags.1.frame', 5682, 4860],
      ['frames', 5691, 4869],
      ['clears.0.frame', 5682, 4860],
    ],
  },
  'time-gfx-draw-angle': {
    before: '90444c1d0790e6d16a627d194b319fc46e6cb10fab20ef6db072583ecfd5ab17',
    edits: [
      ['transcript.0', ' 24', ' 23'],
      ['transcript.2', ' 26', ' 24'],
      ['flags.0.frame', 2099, 2097],
      ['flags.1.frame', 2099, 2097],
      ['frames', 2108, 2106],
      ['clears.0.frame', 2100, 2097],
    ],
  },
  'time-gfx-draw-move': {
    before: '636b439002e789093051db72386e4e3a5acec94b2ed8830415b469abdee24c0e',
    edits: [
      ['transcript.1', ' 158', ' 91'],
      ['transcript.2', ' 311', ' 178'],
      ['transcript.3', ' 467', ' 268'],
      ...Array.from({ length: 15 }, (_, i) => ['flags.' + i + '.frame', 3063, 2665]),
      ['frames', 3071, 2674],
      ['clears.0.frame', 3063, 2665],
    ],
  },
  'time-gfx-draw-x': {
    before: 'ba996db06da34b179c0845d0c690bd84cc3bd0d26eb6556eefdeeb6e4f2dab63',
    edits: [
      ['transcript.1', ' 50', ' 51'],
      ['flags.0.frame', 1878, 1879],
      ['flags.1.frame', 1878, 1879],
      ['frames', 1886, 1887],
      ['clears.0.frame', 1878, 1879],
    ],
  },
  'time-gfx-get': {
    before: '8b8ded218f31321f887d53b8e5bd6b3d98f79bd963dbc1e2c67abb640a8e0cdb',
    edits: [
      ['transcript.0', ' 305', ' 304'],
      ['transcript.1', ' 630', ' 629'],
      ['flags.0.frame', 2927, 2925],
      ['flags.1.frame', 2927, 2925],
      ['frames', 2949, 2947],
      ['clears.0.frame', 2927, 2925],
    ],
  },
  'time-gfx-put': {
    before: '5a584c2cd1d29638d4ccba49cc25c6bcd3d4c3df4b13a1819ccb4b350742dbce',
    edits: [
      ['transcript.2', ' 592', ' 573'],
      ['transcript.3', ' 595', ' 548'],
      ...Array.from({ length: 23 }, (_, i) => ['flags.' + i + '.frame', 3398, 3332]),
      ['frames', 3420, 3354],
      ['clears.0.frame', 3398, 3332],
    ],
  },
  'time-line-bf': {
    before: '800d234b86553e019b754ab33b839a2f8da55df8638d87723b5d7b4c8f4d33e0',
    edits: [
      ['transcript.0', ' 5300', ' 5305'],
      ['transcript.1', ' 41729', ' 41737'],
      ['flags.0.frame', 48929, 48942],
      ['flags.1.frame', 48929, 48942],
      ['frames', 48937, 48950],
      ['clears.0.frame', 48929, 48942],
    ],
  },
  'time-line-box': {
    before: 'ff4da24c9ebd5d591bada3da82ca8995b3b99811a49f7af6c9250d60e31c8198',
    edits: [
      ['transcript.0', ' 901', ' 468'],
      ['transcript.1', ' 2286', ' 1054'],
      ['flags.0.frame', 5074, 3409],
      ['flags.1.frame', 5074, 3409],
      ['frames', 5082, 3417],
      ['clears.0.frame', 5074, 3409],
    ],
  },
  'time-line-d45': {
    before: 'd4c13ce7189b0a04824ea719db9434ee726619450cb152f06f1cfe8ccafb7a25',
    edits: [
      ['transcript.4', ' 287', ' 278'],
      ['transcript.5', ' 594', ' 566'],
      ...Array.from({ length: 27 }, (_, i) => ['flags.' + i + '.frame', 3332, 3295]),
      ['frames', 3341, 3304],
      ['clears.0.frame', 3332, 3295],
    ],
  },
  'time-line-h': {
    before: '6c8c01110d5206dd615a4f67c33dd530b50cb95a74de9de15a583eed9083470e',
    edits: [
      ['transcript.3', ' 163', ' 149'],
      ['transcript.4', ' 327', ' 214'],
      ['transcript.5', ' 708', ' 369'],
      ...Array.from({ length: 27 }, (_, i) => ['flags.' + i + '.frame', 3482, 3016]),
      ['frames', 3491, 3024],
      ['clears.0.frame', 3482, 3016],
    ],
  },
  'time-line-preset': {
    before: 'a4f5bbd9662c78ea647e779b13bf19530b639ea4270d3047dcaf35dbc9025b48',
    edits: [
      ['transcript.0', ' 708', ' 369'],
      ['transcript.1', ' 708', ' 369'],
      ['flags.0.frame', 3289, 2611],
      ['flags.1.frame', 3289, 2611],
      ['frames', 3297, 2619],
      ['clears.0.frame', 3289, 2611],
    ],
  },
  'time-line-slope': {
    before: 'bee5024e67b01b060ce4865efd156b1bbe42148303c5e674c4b5222bf13beccc',
    edits: [
      ['transcript.0', ' 745', ' 716'],
      ['transcript.1', ' 715', ' 688'],
      ['flags.0.frame', 3345, 3290],
      ['flags.1.frame', 3345, 3290],
      ['frames', 3353, 3298],
      ['clears.0.frame', 3345, 3290],
    ],
  },
  'time-line-v': {
    before: '8566e962735c37eb4de00eabadaa82c8e840966f0b181b5b1dabddfde68e64d3',
    edits: [
      ['transcript.3', ' 185', ' 172'],
      ['transcript.4', ' 330', ' 216'],
      ['transcript.5', ' 685', ' 365'],
      ['flags.0.frame', 3496, 3048],
      ['flags.1.frame', 3496, 3048],
      ['flags.2.frame', 3496, 3048],
      ['flags.3.frame', 3496, 3048],
      ['flags.4.frame', 3496, 3048],
      ['flags.5.frame', 3496, 3048],
      ['flags.6.frame', 3496, 3048],
      ['flags.7.frame', 3496, 3048],
      ['flags.8.frame', 3496, 3048],
      ['flags.9.frame', 3496, 3048],
      ['flags.10.frame', 3496, 3048],
      ['flags.11.frame', 3496, 3048],
      ['flags.12.frame', 3496, 3048],
      ['flags.13.frame', 3496, 3048],
      ['flags.14.frame', 3496, 3048],
      ['flags.15.frame', 3496, 3048],
      ['flags.16.frame', 3496, 3048],
      ['flags.17.frame', 3496, 3048],
      ['flags.18.frame', 3496, 3048],
      ['flags.19.frame', 3496, 3048],
      ['flags.20.frame', 3496, 3048],
      ['flags.21.frame', 3496, 3048],
      ['flags.22.frame', 3496, 3048],
      ['flags.23.frame', 3496, 3049],
      ['flags.24.frame', 3496, 3049],
      ['flags.25.frame', 3496, 3049],
      ['flags.26.frame', 3496, 3049],
      ['frames', 3505, 3057],
      ['clears.0.frame', 3496, 3049],
    ],
  },
};
function applyTiming(name, record, digest) {
  if (graphics[name]) {
    const { before, edits } = graphics[name];
    assert.equal(digest(record), before, name + ' before the graphics timing change');
    for (const [field, oldValue, newValue] of edits) {
      const keys = field.split('.'), key = keys.pop();
      const parent = keys.reduce((obj, k) => obj[k], record);
      assert.equal(parent[key], oldValue, name + ' ' + field);
      parent[key] = newValue;
    }
  }
  return [name, digest(record)];
}
module.exports = { graphics, applyTiming };
