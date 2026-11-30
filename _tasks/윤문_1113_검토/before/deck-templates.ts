export const deckTemplates=[{id:'red',name:'빨간 띠'},{id:'note',name:'공책'},{id:'chalk',name:'칠판'},{id:'night',name:'밤하늘'},{id:'mint',name:'민트'},{id:'news',name:'신문'},{id:'poster',name:'포스터'},{id:'block',name:'블록'},{id:'peach',name:'살구'},{id:'chip',name:'회로'}] as const;
export type DeckTemplate=typeof deckTemplates[number]['id'];
