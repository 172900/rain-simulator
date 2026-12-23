// 자동으로 만든 값(tools/sound/build-tables.mjs). 손으로 고치지 말고 다시 맞춘다.
// i 는 비의 세기(밀도). out 은 바깥, win 은 창가. 값의 뜻은 voices.js 의 BASE 와 docs/소리.md 를 본다.
export const TABLES = {
  keep: {
    out: [
      {"i":0.25,"classic":1,"sway":0.45,"lean":0.4,"grainRate":1400,"grainFar":14,"grainHz":2200,"grainSpread":0.9,"near":0.012,"nearRate":1.5,"nearHz":1300,"splash":0.2,"plip":0.02,"verb":0.08,"nearVerb":0.14,"grain":0.0064,"eq":{"shelfHz":3538,"shelfDb":-8,"bodyHz":633.3,"bodyDb":6},"level":0.8},
      {"i":0.5,"classic":1,"sway":0.45,"lean":0.4,"grainRate":1400,"grainFar":14,"grainHz":2200,"grainSpread":0.9,"near":0.012,"nearRate":1.5,"nearHz":1300,"splash":0.2,"plip":0.02,"verb":0.08,"nearVerb":0.14,"grain":0.01955,"eq":{"shelfHz":6937,"shelfDb":-3.519,"bodyHz":396,"bodyDb":1.351},"level":-2.3},
      {"i":0.7,"classic":1,"sway":0.45,"lean":0.4,"grainRate":1400,"grainFar":14,"grainHz":2200,"grainSpread":0.9,"near":0.012,"nearRate":1.5,"nearHz":1300,"splash":0.2,"plip":0.02,"verb":0.08,"nearVerb":0.14,"grain":0.01002,"eq":{"shelfHz":3469,"shelfDb":-4.794,"bodyHz":641.2,"bodyDb":2.734},"level":-0.6},
      {"i":1,"classic":1,"sway":0.45,"lean":0.4,"grainRate":1400,"grainFar":14,"grainHz":2200,"grainSpread":0.9,"near":0.012,"nearRate":1.5,"nearHz":1300,"splash":0.2,"plip":0.02,"verb":0.08,"nearVerb":0.14,"grain":0.006,"eq":{"shelfHz":3790,"shelfDb":-5.514,"bodyHz":772.5,"bodyDb":3.365},"level":-1.3},
    ],
    win: [
      {"i":0.25,"sway":0.5,"lean":0.4,"bandSway":0.4,"bandFlutter":0.3,"grain":0.0045,"grainRate":500,"grainFar":8,"grainHz":1100,"grainSpread":0.7,"near":0.035,"nearRate":0.6964,"nearHz":1300,"tap":0.75,"splash":0.2,"plip":0,"verb":0.12,"nearVerb":0.2,"oct":[-21.9,-16.6,-18.6,-12.5,-13.3,-23.7,-33.7,-43,-47],"level":-2.1},
      {"i":0.5,"sway":0.5,"lean":0.4,"bandSway":0.4,"bandFlutter":0.3,"grain":0.0045,"grainRate":500,"grainFar":8,"grainHz":1100,"grainSpread":0.7,"near":0.035,"nearRate":1.6,"nearHz":1300,"tap":0.75,"splash":0.2,"plip":0,"verb":0.12,"nearVerb":0.2,"oct":[-21.9,-16.6,-18.6,-12.5,-13.3,-23.7,-33.7,-43,-47],"level":2.9},
      {"i":0.7,"sway":0.5,"lean":0.4,"bandSway":0.4,"bandFlutter":0.3,"grain":0.0045,"grainRate":500,"grainFar":8,"grainHz":1100,"grainSpread":0.7,"near":0.035,"nearRate":2.396,"nearHz":1300,"tap":0.75,"splash":0.2,"plip":0,"verb":0.12,"nearVerb":0.2,"oct":[-21.9,-16.6,-18.6,-12.5,-13.3,-23.7,-33.7,-43,-47],"level":5.4},
      {"i":1,"sway":0.5,"lean":0.4,"bandSway":0.4,"bandFlutter":0.3,"grain":0.0045,"grainRate":500,"grainFar":8,"grainHz":1100,"grainSpread":0.7,"near":0.035,"nearRate":3.676,"nearHz":1300,"tap":0.75,"splash":0.2,"plip":0,"verb":0.12,"nearVerb":0.2,"oct":[-21.9,-16.6,-18.6,-12.5,-13.3,-23.7,-33.7,-43,-47],"level":8.4},
    ],
  },
  dense: {
    out: [
      {"i":0.25,"grainRate":1600,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.018,"nearRate":1.3,"tap":0,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.01974,"grainHz":1654,"grainSpread":0.9088,"grainFar":22.61,"bandSway":0.4334,"bandFlutter":1.043,"sway":0.8964,"oct":[-28.9,-23.3,-16.2,-12.2,-14.5,-21.5,-55,-90,-54.2],"level":1},
      {"i":0.5,"grainRate":4500,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.018,"nearRate":1.3,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.03835,"grainHz":989.6,"grainSpread":0.8462,"grainFar":14.51,"bandSway":1,"bandFlutter":1.075,"sway":0.674,"oct":[-24.4,-17.2,-90,-90,-29.7,-90,-23.6,-26.8,-28],"level":2.2},
      {"i":0.7,"grainRate":6500,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.018,"nearRate":1.3,"tap":0,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.02539,"grainHz":1365,"grainSpread":0.976,"grainFar":20.68,"bandSway":0.6114,"bandFlutter":0.9571,"sway":0.5983,"oct":[-25.2,-19.1,-15.8,-13.8,-15.4,-24.7,-43.1,-52.1,-51.4],"level":7.9},
      {"i":1,"grainRate":9000,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.018,"nearRate":1.3,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.03492,"grainHz":1000,"grainSpread":0.6955,"grainFar":8,"bandSway":0.5774,"bandFlutter":0.8435,"sway":0.5078,"oct":[-17.4,-15.3,-30.1,-15,-25.4,-90,-39,-45.2,-51.9],"level":9.2},
    ],
    win: [
      {"i":0.25,"grainRate":1137,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.09,"nearRate":0.8706,"tap":0.75,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.02009,"grainHz":1285,"grainSpread":1.039,"grainFar":25.01,"bandSway":0.1717,"bandFlutter":0.6502,"sway":0.7754,"oct":[-9.5,-11.2,-20.1,-11.8,-14.9,-45,-42.4,-53,-55.4],"level":-5},
      {"i":0.5,"grainRate":2600,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.09,"nearRate":2,"tap":0.75,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.02009,"grainHz":1102,"grainSpread":1.039,"grainFar":25.01,"bandSway":0.1717,"bandFlutter":0.6502,"sway":0.7754,"oct":[-9.5,-11.2,-20.1,-11.8,-14.9,-45,-42.4,-53,-55.4],"level":0},
      {"i":0.7,"grainRate":3489,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.09,"nearRate":2.995,"tap":0.75,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.02009,"grainHz":1213,"grainSpread":1.039,"grainFar":25.01,"bandSway":0.1717,"bandFlutter":0.6502,"sway":0.7754,"oct":[-9.5,-11.2,-20.1,-11.8,-14.9,-45,-42.4,-53,-55.4],"level":2.5},
      {"i":1,"grainRate":4527,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.09,"nearRate":4.595,"tap":0.75,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.02009,"grainHz":1105,"grainSpread":1.039,"grainFar":25.01,"bandSway":0.1717,"bandFlutter":0.6502,"sway":0.7754,"oct":[-9.5,-11.2,-20.1,-11.8,-14.9,-45,-42.4,-53,-55.4],"level":5.5},
    ],
  },
  fitted: {
    out: [
      {"i":0.25,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.7,"splash":0.3,"plip":0.04,"grain":0.007065,"grainRate":1122,"grainFar":5.001,"grainHz":4577,"grainSpread":1.299,"near":0.25,"nearRate":2.415,"nearHz":1169,"bandSway":1.061,"bandFlutter":0.9621,"sway":1.131,"oct":[-28.3,-22.7,-15.8,-11.7,-13.8,-19,-26.5,-33.6,-90],"level":2.6},
      {"i":0.5,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.7,"splash":0.3,"plip":0.04,"grain":0.013,"grainRate":5587,"grainFar":29.21,"grainHz":1851,"grainSpread":0.7615,"near":0.1482,"nearRate":2.135,"nearHz":1015,"bandSway":0.3354,"bandFlutter":0.4922,"sway":0.2845,"oct":[-23,-15.8,-17.1,-13.3,-13.8,-17.4,-19.6,-24.2,-27.1],"level":4.7},
      {"i":0.7,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.7,"splash":0.3,"plip":0.04,"grain":0.003,"grainRate":2060,"grainFar":15.53,"grainHz":2962,"grainSpread":1.526,"near":0.06955,"nearRate":16.51,"nearHz":701.4,"bandSway":0.003895,"bandFlutter":0.3464,"sway":0.05,"oct":[-24.5,-18.6,-14.9,-12.5,-13.5,-18.6,-23.7,-30.1,-35.3],"level":10.1},
      {"i":1,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.7,"splash":0.3,"plip":0.04,"grain":0.008316,"grainRate":863.1,"grainFar":9.462,"grainHz":1780,"grainSpread":0.9098,"near":0.008006,"nearRate":4.508,"nearHz":774.1,"bandSway":0.3183,"bandFlutter":0.7483,"sway":0.6467,"oct":[-17.1,-14.7,-18.1,-11.4,-13.8,-18,-23.4,-28.6,-35.9],"level":13.4},
    ],
    win: [
      {"i":0.25,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.7,"splash":0.3,"plip":0,"tap":0.75,"grain":0.004756,"grainRate":864.5,"grainFar":60,"grainHz":2878,"grainSpread":1.211,"near":0.2285,"nearRate":2.046,"nearHz":716.4,"bandSway":0.6443,"bandFlutter":0.3884,"sway":0.05,"oct":[-9.5,-11.1,-24.3,-11.1,-15.2,-21.3,-27.1,-32.8,-41],"level":-3.7},
      {"i":0.5,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.7,"splash":0.3,"plip":0,"tap":0.75,"grain":0.004756,"grainRate":2882,"grainFar":60,"grainHz":2214,"grainSpread":1.211,"near":0.2285,"nearRate":4.7,"nearHz":716.4,"bandSway":0.6443,"bandFlutter":0.3884,"sway":0.05,"oct":[-9.5,-11.1,-24.3,-11.1,-15.2,-21.3,-27.1,-32.8,-41],"level":1.2},
      {"i":0.7,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.7,"splash":0.3,"plip":0,"tap":0.75,"grain":0.004756,"grainRate":1297,"grainFar":60,"grainHz":2549,"grainSpread":1.211,"near":0.2285,"nearRate":7.038,"nearHz":716.4,"bandSway":0.6443,"bandFlutter":0.3884,"sway":0.05,"oct":[-9.5,-11.1,-24.3,-11.1,-15.2,-21.3,-27.1,-32.8,-41],"level":2.8},
      {"i":1,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.7,"splash":0.3,"plip":0,"tap":0.75,"grain":0.004756,"grainRate":864.5,"grainFar":60,"grainHz":2188,"grainSpread":1.211,"near":0.2285,"nearRate":10.8,"nearHz":716.4,"bandSway":0.6443,"bandFlutter":0.3884,"sway":0.05,"oct":[-9.5,-11.1,-24.3,-11.1,-15.2,-21.3,-27.1,-32.8,-41],"level":5.8},
    ],
  },
  drops: {
    out: [
      {"i":0.25,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.75,"splash":0.45,"plip":0.1,"grain":0.006359,"grainRate":1122,"grainFar":5.001,"grainHz":4577,"grainSpread":1.299,"near":0.2191,"nearRate":5,"nearHz":1350,"bandSway":1.061,"bandFlutter":0.9621,"sway":1.131,"oct":[-28.3,-22.7,-15.8,-11.8,-14,-19.8,-28.5,-36.2,-90],"level":2.5},
      {"i":0.5,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.75,"splash":0.45,"plip":0.1,"grain":0.0117,"grainRate":5587,"grainFar":29.21,"grainHz":1851,"grainSpread":0.7615,"near":0.1264,"nearRate":10,"nearHz":1350,"bandSway":0.3354,"bandFlutter":0.4922,"sway":0.2845,"oct":[-23,-15.9,-17.2,-13.3,-14,-17.9,-19.8,-24.5,-27.3],"level":4.4},
      {"i":0.7,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.75,"splash":0.45,"plip":0.1,"grain":0.0027,"grainRate":2060,"grainFar":15.53,"grainHz":2962,"grainSpread":1.526,"near":0.07991,"nearRate":16.51,"nearHz":1350,"bandSway":0.003895,"bandFlutter":0.3464,"sway":0.05,"oct":[-24.5,-18.6,-14.8,-12.4,-13.6,-18.8,-24.1,-30.8,-35.8],"level":10},
      {"i":1,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.75,"splash":0.45,"plip":0.1,"grain":0.007484,"grainRate":863.1,"grainFar":9.462,"grainHz":1780,"grainSpread":0.9098,"near":0.07991,"nearRate":15,"nearHz":1350,"bandSway":0.3183,"bandFlutter":0.7483,"sway":0.6467,"oct":[-17.1,-14.7,-18.1,-11.5,-13.9,-18.3,-23.8,-29.1,-36.5],"level":14.1},
    ],
    win: [
      {"i":0.25,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.75,"splash":0.45,"plip":0,"tap":0.75,"grain":0.00428,"grainRate":864.5,"grainFar":60,"grainHz":2878,"grainSpread":1.211,"near":0.2476,"nearRate":3.047,"nearHz":1350,"bandSway":0.6443,"bandFlutter":0.3884,"sway":0.05,"oct":[-9.5,-11.3,-90,-11.4,-19.2,-20.4,-28.5,-35.2,-46.7],"level":-3.7},
      {"i":0.5,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.75,"splash":0.45,"plip":0,"tap":0.75,"grain":0.00428,"grainRate":2882,"grainFar":60,"grainHz":2214,"grainSpread":1.211,"near":0.2476,"nearRate":7,"nearHz":1350,"bandSway":0.6443,"bandFlutter":0.3884,"sway":0.05,"oct":[-9.5,-11.3,-90,-11.4,-19.2,-20.4,-28.5,-35.2,-46.7],"level":0.1},
      {"i":0.7,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.75,"splash":0.45,"plip":0,"tap":0.75,"grain":0.00428,"grainRate":1297,"grainFar":60,"grainHz":2549,"grainSpread":1.211,"near":0.2476,"nearRate":10.48,"nearHz":1350,"bandSway":0.6443,"bandFlutter":0.3884,"sway":0.05,"oct":[-9.5,-11.3,-90,-11.4,-19.2,-20.4,-28.5,-35.2,-46.7],"level":1.8},
      {"i":1,"lean":0.4,"verb":0.1,"nearVerb":0.16,"nearSpread":0.75,"splash":0.45,"plip":0,"tap":0.75,"grain":0.00428,"grainRate":864.5,"grainFar":60,"grainHz":2188,"grainSpread":1.211,"near":0.2476,"nearRate":16.08,"nearHz":1350,"bandSway":0.6443,"bandFlutter":0.3884,"sway":0.05,"oct":[-9.5,-11.3,-90,-11.4,-19.2,-20.4,-28.5,-35.2,-46.7],"level":4.4},
    ],
  },
};
