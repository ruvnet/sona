// Artistic coefficients for the atlas. No inferred tissue properties.
// Fill from the opposite side, broad reflection, tight reflection, edge intensity.
const classic=[0,.18,.4,1]
const surfaces={
 skeleton:[.085,.16,.045,.71],
 organs:[.17,.32,.44,.72],
 muscles:[.13,.19,.08,.61],
 arteries:[.11,.26,.28,.78],
 veins:[.11,.26,.28,.78],
 nerves:[.075,.2,.09,.86]
}
export function surface(key,look,enabled=true){
 return enabled&&look!=='xray'&&Object.hasOwn(surfaces,key)?surfaces[key]:classic
}
