export const provenance={kind:'procedural-unvalidated',source:'Original synthetic centerlines informed by standard anatomy; not derived from patient data',review:'Specialist review required'};
const p=(x,y,z)=>[x,y,z];
const smooth = value => {
 const t=Math.max(0,Math.min(1,value));
 return t*t*(3-2*t);
};

export function esophagealInletScale(z){
 // A short transverse slit below the posterior hypopharynx.
 return 1-.77*smooth((z+53)/3)*smooth((-43-z)/3);
}

const lowerPharynx=p(0,-1,-34), esophagealInlet=p(0,-7.3,-47);
function hypopharyngealScale(z){
 // The mucosal walls come together behind the cricoid, over the inlet.
 const pharyngealWidth=.56+.44*smooth((z+41)/6);
 const inletNarrowing=.44+.56*smooth((z+46.7)/3.2);
 return pharyngealWidth*inletNarrowing;
}
// Shallow lateral extensions of the same hypopharyngeal cavity. These are
// surface landmarks; only the posterior hypopharynx continues to the inlet.
export const piriformRecesses=[-1,1].map(side=>({
 id:side<0?'rightPiriform':'leftPiriform',
 points:[p(side*3.3,-2.5,-33),p(side*4.0,-3.4,-38.1),p(side*2.75,-4.6,-40.0)],
 radius:1.38,endRadius:.48,
}));

export const segments={
 oral:{label:{en:'Oral cavity',ja:'口腔'},r:5.2,points:[p(0,0,8),p(0,0,0),p(0,-1,-10),p(0,-2,-18)],next:['pharynx']},
 pharynx:{label:{en:'Pharynx (synthetic)',ja:'咽頭（合成）'},r:5.8,points:[p(0,-2,-18),p(0,-2,-26),lowerPharynx],next:['larynx','hypopharynx']},
 hypopharynx:{label:{en:'Hypopharynx',ja:'下咽頭'},r:3.15,yScale:hypopharyngealScale,points:[lowerPharynx,p(0,-4.1,-37.4),
  p(0,-7.65,-41),p(0,-8.05,-44.6),esophagealInlet],next:['esophagus']},
 esophagus:{label:{en:'Esophagus',ja:'食道'},r:3.2,yScale:esophagealInletScale,points:[esophagealInlet,p(-1,-8,-62),p(0,-10,-96),p(0,-13,-133),p(2,-13,-153)],next:['cardia']},
 cardia:{label:{en:'Cardia',ja:'噴門'},r:4.5,points:[p(2,-13,-153),p(4,-11,-160),p(8,-8,-167)],next:['stomach']},
 stomach:{label:{en:'Stomach (synthetic)',ja:'胃（合成）'},r:10.5,points:[p(8,-8,-167),p(15,-3,-171),p(15,-10,-179),p(9,-15,-190),p(2,-14,-198),p(-4,-8,-203)],next:['pylorus']},
 pylorus:{label:{en:'Pylorus',ja:'幽門'},r:2.8,points:[p(-4,-8,-203),p(-8,-8,-206),p(-11,-10,-210)],next:['duodenum']},
 duodenum:{label:{en:'Duodenal bulb / descending part',ja:'十二指腸球部・下行部'},r:3.6,points:[p(-11,-10,-210),p(-16,-11,-214),p(-16,-16,-223),p(-12,-22,-230)],next:[]},
 larynx:{label:{en:'Larynx and glottis',ja:'喉頭・声門'},r:3.4,points:[p(0,-1,-34),p(0,3,-39),p(0,4,-47)],next:['trachea']},
 trachea:{label:{en:'Trachea',ja:'気管'},r:4.8,ring:true,points:[p(0,4,-47),p(0,4,-62),p(0,3,-79),p(0,2,-96)],next:['rightMain','leftMain']},
 rightMain:{label:{en:'Right main bronchus',ja:'右主気管支'},r:3.7,ring:true,points:[p(0,2,-96),p(-5,1,-104),p(-11,0,-113)],next:['rUpper','bronchusIntermedius']},
 leftMain:{label:{en:'Left main bronchus',ja:'左主気管支'},r:3.4,ring:true,points:[p(0,2,-96),p(5,2,-105),p(12,1,-117)],next:['lUpper','lLower']},
 rUpper:{label:{en:'Right upper lobar bronchus',ja:'右上葉気管支'},r:2.5,points:[p(-11,0,-113),p(-14,5,-117),p(-17,8,-120)],next:['RB1','RB2','RB3']},
 bronchusIntermedius:{label:{en:'Bronchus intermedius',ja:'中間気管支幹'},r:2.7,points:[p(-11,0,-113),p(-14,-3,-123),p(-15,-5,-132)],next:['rMiddle','rLower']},
 rMiddle:{label:{en:'Right middle lobar bronchus',ja:'右中葉気管支'},r:2.0,points:[p(-15,-5,-132),p(-20,-3,-140)],next:['RB4','RB5']},
 rLower:{label:{en:'Right lower lobar bronchus',ja:'右下葉気管支'},r:2.2,points:[p(-15,-5,-132),p(-16,-10,-141)],next:['RB6','RB8']},
 lUpper:{label:{en:'Left upper lobar bronchus',ja:'左上葉気管支'},r:2.5,points:[p(12,1,-117),p(15,4,-119),p(18,5,-123)],next:['LB1_2','LB3']},
 lLower:{label:{en:'Left lower lobar bronchus',ja:'左下葉気管支'},r:2.3,points:[p(12,1,-117),p(16,-5,-131)],next:['LB6','LB8']},
 RB1:{label:{en:'RB1 apical',ja:'右B1 肺尖'},r:1.5,points:[p(-17,8,-120),p(-17,12,-121),p(-18,15,-113)],next:[]},
 RB2:{label:{en:'RB2 posterior',ja:'右B2 後'},r:1.5,points:[p(-17,8,-120),p(-21,7,-123),p(-24,2,-122)],next:[]},
 RB3:{label:{en:'RB3 anterior',ja:'右B3 前'},r:1.5,points:[p(-17,8,-120),p(-18,11,-126),p(-19,16,-130)],next:[]},
 RB4:{label:{en:'RB4 lateral',ja:'右B4 外側'},r:1.4,points:[p(-20,-3,-140),p(-25,-1,-147)],next:[]},
 RB5:{label:{en:'RB5 medial',ja:'右B5 内側'},r:1.4,points:[p(-20,-3,-140),p(-17,3,-146)],next:[]},
 RB6:{label:{en:'RB6 superior',ja:'右B6 上'},r:1.4,points:[p(-16,-10,-141),p(-18,-14,-142),p(-20,-19,-136)],next:[]},
 RB8:{label:{en:'Right basal bronchi (model limit)',ja:'右底区域枝（モデル限界）'},r:1.4,points:[p(-16,-10,-141),p(-19,-11,-150)],next:[]},
 LB1_2:{label:{en:'LB1+2 apicoposterior',ja:'左B1+2 肺尖後'},r:1.4,points:[p(18,5,-123),p(21,3,-124),p(24,0,-115)],next:[]},
 LB3:{label:{en:'LB3 anterior',ja:'左B3 前'},r:1.4,points:[p(18,5,-123),p(22,7,-127),p(25,11,-130)],next:[]},
 LB6:{label:{en:'LB6 superior',ja:'左B6 上'},r:1.4,points:[p(16,-5,-131),p(19,-10,-132),p(21,-15,-126)],next:[]},
 LB8:{label:{en:'Left basal bronchi (model limit)',ja:'左底区域枝（モデル限界）'},r:1.4,points:[p(16,-5,-131),p(21,-8,-146)],next:[]}
};
export const gastric22=['A1','L1','P1','G1','A2','L2','P2','G2','A3','L3','P3','G3','A4','L4','P4','G4','A5','L5','P5','A6','L6','P6'];
export const gastricRegion={
 A1:{en:'Antrum anterior',ja:'胃前庭部 前壁'},L1:{en:'Antrum lesser curvature',ja:'胃前庭部 小彎'},P1:{en:'Antrum posterior',ja:'胃前庭部 後壁'},G1:{en:'Antrum greater curvature',ja:'胃前庭部 大彎'},
 A2:{en:'Lower body anterior',ja:'胃体下部 前壁'},L2:{en:'Lower body lesser curvature',ja:'胃体下部 小彎'},P2:{en:'Lower body posterior',ja:'胃体下部 後壁'},G2:{en:'Lower body greater curvature',ja:'胃体下部 大彎'},
 A3:{en:'Middle/upper body anterior',ja:'胃体中上部 前壁'},L3:{en:'Middle/upper body lesser curvature',ja:'胃体中上部 小彎'},P3:{en:'Middle/upper body posterior',ja:'胃体中上部 後壁'},G3:{en:'Middle/upper body greater curvature',ja:'胃体中上部 大彎'},
 A4:{en:'Fundus/cardia anterior',ja:'胃底部・噴門部 前壁'},L4:{en:'Fundus/cardia lesser curvature',ja:'胃底部・噴門部 小彎'},P4:{en:'Fundus/cardia posterior',ja:'胃底部・噴門部 後壁'},G4:{en:'Fundus/cardia greater curvature',ja:'胃底部・噴門部 大彎'},
 A5:{en:'Middle/upper body anterior (retroflex)',ja:'胃体中上部 前壁（反転）'},L5:{en:'Middle/upper body lesser curvature (retroflex)',ja:'胃体中上部 小彎（反転）'},P5:{en:'Middle/upper body posterior (retroflex)',ja:'胃体中上部 後壁（反転）'},
 A6:{en:'Incisura anterior',ja:'胃角部 前壁'},L6:{en:'Incisura lesser curvature',ja:'胃角部 小彎'},P6:{en:'Incisura posterior',ja:'胃角部 後壁'}
};
