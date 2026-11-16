// Textos clásicos en dominio público para los dameros, incluidos en la propia app. Se suman a
// las citas de Wikiquote (datos/citas.json) y son lo único disponible si ese archivo falta.
export interface Texto {
  texto: string;
  autor: string;
  obra?: string;
}

export const TEXTOS: Texto[] = [
  {
    texto: 'En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga antigua, rocín flaco y galgo corredor.',
    autor: 'Miguel de Cervantes', obra: 'Don Quijote de la Mancha',
  },
  {
    texto: 'La libertad, Sancho, es uno de los más preciosos dones que a los hombres dieron los cielos; con ella no pueden igualarse los tesoros que encierra la tierra ni el mar encubre.',
    autor: 'Miguel de Cervantes', obra: 'Don Quijote de la Mancha',
  },
  {
    texto: 'Volverán las oscuras golondrinas en tu balcón sus nidos a colgar, y otra vez con el ala a sus cristales jugando llamarán.',
    autor: 'Gustavo Adolfo Bécquer', obra: 'Rimas',
  },
  {
    texto: '¿Qué es la vida? Un frenesí. ¿Qué es la vida? Una ilusión, una sombra, una ficción, y el mayor bien es pequeño; que toda la vida es sueño, y los sueños, sueños son.',
    autor: 'Pedro Calderón de la Barca', obra: 'La vida es sueño',
  },
  {
    texto: 'Nuestras vidas son los ríos que van a dar en la mar, que es el morir; allí van los señoríos derechos a se acabar y consumir.',
    autor: 'Jorge Manrique', obra: 'Coplas por la muerte de su padre',
  },
  {
    texto: 'Érase un hombre a una nariz pegado, érase una nariz superlativa, érase una nariz sayón y escriba, érase un peje espada muy barbado.',
    autor: 'Francisco de Quevedo', obra: 'A una nariz',
  },
  {
    texto: 'Caminante, son tus huellas el camino y nada más; caminante, no hay camino, se hace camino al andar. Al andar se hace camino, y al volver la vista atrás se ve la senda que nunca se ha de volver a pisar.',
    autor: 'Antonio Machado', obra: 'Proverbios y cantares',
  },
  {
    texto: 'Con diez cañones por banda, viento en popa, a toda vela, no corta el mar, sino vuela un velero bergantín.',
    autor: 'José de Espronceda', obra: 'Canción del pirata',
  },
  {
    texto: '¡Qué descansada vida la del que huye del mundanal ruido, y sigue la escondida senda, por donde han ido los pocos sabios que en el mundo han sido!',
    autor: 'Fray Luis de León', obra: 'Vida retirada',
  },
  {
    texto: 'Juventud, divino tesoro, ¡ya te vas para no volver! Cuando quiero llorar, no lloro, y a veces lloro sin querer.',
    autor: 'Rubén Darío', obra: 'Canción de otoño en primavera',
  },
  {
    texto: 'Nada te turbe, nada te espante, todo se pasa, Dios no se muda; la paciencia todo lo alcanza; quien a Dios tiene nada le falta: solo Dios basta.',
    autor: 'Santa Teresa de Jesús',
  },
  {
    texto: 'Un soneto me manda hacer Violante, que en mi vida me he visto en tanto aprieto; catorce versos dicen que es soneto; burla burlando van los tres delante.',
    autor: 'Lope de Vega', obra: 'Soneto de repente',
  },
];
