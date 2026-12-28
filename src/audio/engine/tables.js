// 코드로 만드는 비의 값. 2차 듣기에서 주인이 장마비로 고른 「사」(지직거림을 없앤 판에서 높은 소리를 더 낮춘 것)다.
// i 는 비의 양. 값의 뜻은 voices.js 의 BASE 와 docs/소리.md 를 본다. 녹음에 맞춰 찾은 값이라 하나씩 손대지 않는다.
export const TABLE = {
  shape: {"short":0.3068,"rise":0.0003012,"hit":1.238,"dark":0},
  rows: [
    {"i":0.25,"grainRate":2814,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.001677,"nearRate":1.3,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.002,"grainHz":1709,"grainSpread":0.4831,"grainFar":12.78,"bandSway":0.4,"bandFlutter":0.5,"sway":0.8964,"oct":[-67,-56.4,-46.3,-42.7,-37.3,-34.2,-40.2,-59.2,-66.7],"level":24.8,"tone":[4.6,3.9,2.3,6,3.4,5.6,-0.4,-0.8,-2.9,-7.7,-3.4,-13.5,-8.1,-10.1,-7.9,-11.2],"air":0.007499,"heavy":0.8437},
    {"i":0.5,"grainRate":3534,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.00426,"nearRate":1.3,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.002,"grainHz":2013,"grainSpread":2.3,"grainFar":4.573,"bandSway":0.4,"bandFlutter":0.5,"sway":0.674,"oct":[-38.7,-27,-29.6,-24.5,-27.8,-34.8,-41.3,-46.7,-55.2],"level":21.9,"tone":[-3.4,-2.1,3.6,1.3,-2.7,-2.9,6.4,-4.4,5,-1.4,2.4,-2.7,-0.4,-4.3,-5.1,-7.9],"air":0.01094,"heavy":1.3},
    {"i":0.7,"grainRate":5884,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.00393,"nearRate":1.3,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.002,"grainHz":2762,"grainSpread":1.657,"grainFar":4.941,"bandSway":0.4,"bandFlutter":0.5,"sway":0.5983,"oct":[-52,-38.3,-25.1,-27.2,-28.2,-35.4,-40.6,-46.1,-54.2],"level":26,"tone":[-1.9,0.1,-4.9,-1.7,3.6,-2.6,4.1,-4.3,3.5,-4.3,1,-3.4,0.5,-4.2,-0.2,-4.7],"air":0,"heavy":0.7342},
    {"i":1,"grainRate":20000,"lean":0.45,"verb":0.1,"nearVerb":0.16,"near":0.003548,"nearRate":1.3,"nearHz":1400,"nearSpread":0.6,"splash":0.2,"plip":0.03,"grain":0.002,"grainHz":1243,"grainSpread":2.3,"grainFar":3.029,"bandSway":0.4,"bandFlutter":0.5,"sway":0.5078,"oct":[-30.6,-44.2,-90,-51.1,-46.1,-44.2,-44.3,-55.4,-90],"level":37.2,"tone":[3.3,0.3,-2.7,-3.6,-1.8,0,-1,-0.8,0.1,-0.8,-4.5,-7.4,-10.2,-10.1,-8,-13.3],"air":0.318,"heavy":0.2938},
  ],
};
