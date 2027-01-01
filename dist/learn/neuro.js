// Links are identifiers for the explanatory text, independent of the mesh source.
export const neuroRefs = {
  brain: {label:"Johns Hopkins Medicine · Brain anatomy",url:"https://www.hopkinsmedicine.org/health/conditions-and-diseases/anatomy-of-the-brain"},
  cortex: {label:"Cerebral Ischemia · Anatomy of the cerebral cortex",url:"https://www.ncbi.nlm.nih.gov/books/NBK575742/"},
  mc: {label:"StatPearls · Corticospinal tract",url:"https://www.ncbi.nlm.nih.gov/books/NBK535423/"},
  touch: {label:"StatPearls · Postcentral gyrus",url:"https://www.ncbi.nlm.nih.gov/books/NBK549825/"},
  pfc: {label:"StatPearls · Prefrontal cortex",url:"https://www.ncbi.nlm.nih.gov/books/NBK499919/"},
  stop: {label:"Human imaging study · Inhibiting an action",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC8096430/"},
  reaching: {label:"Sensory guidance of reaching in the parietal cortex",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC3100795/"},
  ang: {label:"Review · The angular gyrus",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC4107834/"},
  smg: {label:"Human study · Sound processing in reading",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC3361019/"},
  semantics: {label:"Human imaging · Middle temporal gyrus",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC4686935/"},
  speech: {label:"Review · Human speech and the superior temporal gyrus",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC9447996/"},
  shape: {label:"Neuroscience · Temporal association cortex",url:"https://www.ncbi.nlm.nih.gov/books/NBK11131/"},
  face: {label:"Human anatomy · Fusiform gyrus",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC7417738/"},
  ins: {label:"Review · Sensation and the insula",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC11607240/"},
  ganglia: {label:"StatPearls · Basal ganglia",url:"https://www.ncbi.nlm.nih.gov/books/NBK537141/"},
  memoryCircuit: {label:"Review · Memory circuits beyond the Papez model",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC10164017/"},
  fornix: {label:"Human anatomy · The forniceal commissure",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC9314404/"},
  septum: {label:"National Library of Medicine · Septal nuclei",url:"https://www.ncbi.nlm.nih.gov/mesh/D012686"},
  stria: {label:"Microscopic anatomy of the limbic system",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC10569190/"},
  hab: {label:"Review · Habenula and reward learning",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC3975120/"},
  sh: {label:"Review · Inputs to the habenula",url:"https://pmc.ncbi.nlm.nih.gov/articles/mid/NIHMS79805/"},
  ac: {label:"Human study · Connections between temporal lobes",url:"https://pubmed.ncbi.nlm.nih.gov/9928783/"},
  post: {label:"Review · Vertical gaze pathways",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC8615667/"},
  call: {label:"StatPearls · Corpus callosum",url:"https://www.ncbi.nlm.nih.gov/books/NBK448209/"},
  hyp: {label:"StatPearls · Hypothalamus",url:"https://www.ncbi.nlm.nih.gov/books/NBK525993/"},
  pit: {label:"Endotext · Hypothalamus and pituitary",url:"https://www.ncbi.nlm.nih.gov/books/NBK279126/"},
  lamina: {label:"Review · Thirst and salt appetite",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC11660113/"},
  pineal: {label:"Cleveland Clinic · Pineal gland",url:"https://my.clevelandclinic.org/health/body/23334-pineal-gland"},
  vent: {label:"StatPearls · Ventricular system",url:"https://www.ncbi.nlm.nih.gov/books/NBK532932/"},
  canal: {label:"Human study · Adult spinal cord central canal",url:"https://pubmed.ncbi.nlm.nih.gov/25882650/"},
  mid: {label:"TeachMeAnatomy · The midbrain",url:"https://teachmeanatomy.info/neuroanatomy/brainstem/midbrain/"},
  sup: {label:"StatPearls · Superior colliculus",url:"https://www.ncbi.nlm.nih.gov/books/NBK544224/"},
  brach: {label:"Human imaging · Colliculi and their connections",url:"https://pmc.ncbi.nlm.nih.gov/articles/PMC6694208/"},
  inferior: {label:"StatPearls · Inferior colliculus",url:"https://www.ncbi.nlm.nih.gov/books/NBK554468/"},
  auditory: {label:"Neuroscience · Auditory thalamus",url:"https://www.ncbi.nlm.nih.gov/books/NBK10906/"},
  optic: {label:"TeachMeAnatomy · Visual pathway",url:"https://teachmeanatomy.info/head/cranial-nerves/optic-cnii/"},
  thalamus: {label:"StatPearls · Thalamic pathways",url:"https://www.ncbi.nlm.nih.gov/books/NBK546699/"},
  oculomotor: {label:"StatPearls · Oculomotor nerve",url:"https://www.ncbi.nlm.nih.gov/books/NBK537126/"},
  extraocular: {label:"Neuroscience · Eye muscles",url:"https://www.ncbi.nlm.nih.gov/books/NBK10793/"},
  opht: {label:"TeachMeAnatomy · Ophthalmic nerve",url:"https://teachmeanatomy.info/head/nerves/ophthalmic-nerve/"},
  ciliary: {label:"StatPearls · Ciliary ganglion",url:"https://www.ncbi.nlm.nih.gov/books/NBK553182/"},
};

// Atlas geometry identifies an anatomical structure. Its function is one
// example drawn from a wider network, never a measurement of brain activity.
export const neuro = {};
const add=(name,family,ref,role,detail)=>{
  if(Object.hasOwn(neuro,name) || !Object.hasOwn(neuroRefs,ref))throw new Error('Check neural entry '+name);
  neuro[name]={role,detail,family,ref};
};
function pair(name,family,ref,role,detail) {
  for(const side of ['Left','Right']){
    const key=name.includes('@')?name.replaceAll('@',side.toLowerCase()):side+' '+name;
    const opposite=side==='Left'?'right':'left';
    add(key,family,ref,role,detail.replaceAll('{opposite}',opposite));
  }
}
const cortex='Cortex',memory='Memory and emotion',motor='Movement',stem='Brainstem',
  senses='Sensory pathways',fluid='Fluid spaces',links='Connections',hormones='Hormones',orbit='Eye and orbit';

add('Brain','Overview','brain',
  'Coordinates thought, sensation, movement and automatic body functions.',
  'Catching a ball links visual processing, movement planning and rapid corrections from the cerebellum.');
pair('precentral gyrus',motor,'mc',
  'Contains the primary motor cortex, a major source of voluntary movement signals.',
  'Moving your {opposite} hand engages cells here. Many descending fibers cross in the lower brainstem.');
pair('postcentral gyrus',senses,'touch',
  'Contains the primary sensory map for touch and body position.',
  'Touching the {opposite} hand activates a specific part of this map. Fingertips have a large representation.');
pair('superior frontal gyrus',cortex,'pfc',
  'Parts of this frontal fold help organize actions around a goal.',
  'Preparing several steps in advance draws on frontal networks that keep the goal in mind.');
pair('middle frontal gyrus',cortex,'pfc',
  'Parts of this fold help hold and update information during a task.',
  'Keeping track of the next turn while following directions uses working memory across several regions.');
add('Left inferior frontal gyrus',cortex,'cortex',
  'In many people, part of this fold helps organize spoken language.',
  'Preparing a sentence links frontal regions with temporal areas that process sounds and meaning. Language dominance varies.');
add('Right inferior frontal gyrus',cortex,'stop',
  'Contributes to a network that can interrupt a planned action.',
  'Stopping a button press when a signal changes also recruits motor areas and deep brain circuits.');
add('Orbital gyrus',cortex,'pfc',
  'Part of the frontal surface that helps evaluate possible outcomes.',
  'The orbital surface sits above the eyes. Nearby networks help adjust a choice after the outcome changes.');
pair('superior parietal lobule',cortex,'reaching',
  'Helps combine visual information with signals about limb position.',
  'Reaching for a cup requires an estimate of both the cup’s location and the current position of your hand.');
pair('angular gyrus',cortex,'ang',
  'Works with other regions to integrate meaning, memory and spatial information.',
  'Different parts join different networks. Understanding a sentence and recalling an event can recruit separate combinations.');
pair('supramarginal gyrus',cortex,'smg',
  'A parietal fold involved in networks that handle speech sounds.',
  'Tasks such as judging whether written words rhyme often engage the left side. The two sides have overlapping roles.');
pair('Anterior part of @ superior temporal gyrus',cortex,'speech',
  'Helps analyze complex sounds, including speech.',
  'Different patches along this fold respond to patterns in a voice, including how sounds change over time.');
pair('Posterior part of @ superior temporal gyrus',cortex,'speech',
  'Contributes to distinguishing features of spoken sounds.',
  'Speech perception combines signals from many sites along this fold. The two hemispheres work together.');
pair('middle temporal gyrus',cortex,'semantics',
  'Parts of this fold help connect words and sounds with meaning.',
  'Linking a familiar word to a concept involves temporal and frontal areas working together.');
pair('inferior temporal gyrus',cortex,'shape',
  'Helps the visual system recognize objects from their features.',
  'These circuits help turn patterns of edges and shapes into a recognizable object such as a key.');
pair('fusiform gyrus',cortex,'face',
  'Contains regions that help identify complex visual patterns.',
  'Different patches respond strongly to faces or familiar letter patterns. Recognition also draws on connected areas.');
pair('occipital lobe',cortex,'optic',
  'Contains primary visual cortex and other regions that analyze visual input.',
  'The {opposite} half of the visual scene reaches this side from both eyes. Other regions help interpret what you see.');
pair('insula',cortex,'ins',
  'Helps integrate internal body sensations with attention and emotion.',
  'Noticing your heartbeat draws on networks that include this fold hidden beneath the outer cortex.');

pair('hippocampus',memory,'brain',
  'Helps form memories of events and their spatial context.',
  'Remembering where you parked draws on the hippocampus and wider cortical networks.');
pair('parahippocampal gyrus',memory,'memoryCircuit',
  'Links areas of the cortex with memory circuits near the hippocampus.',
  'Its connections help relate what happened to the place or setting in which it happened.');
pair('cingulate gyrus',memory,'memoryCircuit',
  'Links networks for memory, emotion and the selection of actions.',
  'Its long arc follows the corpus callosum. Different portions participate in different circuits.');
pair('amygdala',memory,'brain',
  'Helps learn which cues predict important events, including rewards and threats.',
  'A familiar sound can acquire emotional significance through experience and affect what you remember.');
pair('fornix of forebrain',memory,'memoryCircuit',
  'Carries signals between the hippocampal region and other memory structures.',
  'Follow its curve toward the mammillary bodies. Other branches run toward the septal region.');
add('Commissure of fornix of forebrain',links,'fornix',
  'A delicate crossing between the two arms of the fornix.',
  'Human tissue studies reveal fine fibers here that routine tract imaging may miss. Their exact role remains under study.');
add('Mammillary body',memory,'memoryCircuit',
  'Relays information within a network important for recalling events.',
  'Signals from the hippocampal region can reach the mammillary bodies through the fornix and continue toward the anterior thalamus.');
add('Septum of telencephalon',memory,'septum',
  'This midline region includes connections with hippocampal circuits.',
  'Nearby septal nuclei communicate with the hippocampus and hypothalamus. The model does not distinguish individual nuclei.');
add('Habenula',memory,'hab',
  'Helps adjust learning when outcomes differ from expectations.',
  'Some cells in the lateral habenula respond when an expected reward fails to arrive.');
pair('stria medullaris of thalamus',links,'sh',
  'Carries input from the forebrain toward the habenula.',
  'This fiber bundle runs along the thalamus and conveys information into circuits involved in motivation.');
add('Stria terminalis',links,'stria',
  'Carries signals from the amygdala toward the hypothalamus and related regions.',
  'Trace its curve alongside the caudate nucleus. It is one of several routes linking emotion and body responses.');

pair('caudate nucleus',motor,'ganglia',
  'Helps select actions and learn from their consequences.',
  'The caudate receives input from the cortex and works with other basal ganglia as you adapt to changing goals.');
pair('putamen',motor,'ganglia',
  'Helps select and refine movements through repeated practice.',
  'A practiced sequence of finger taps engages loops involving the putamen, motor cortex and thalamus.');
pair('globus pallidus',motor,'ganglia',
  'Helps regulate which movement signals continue through the basal ganglia.',
  'Its internal and external segments participate in distinct pathways. This view shows them together.');
pair('internal capsule',links,'mc',
  'A compact bundle carrying movement and sensory signals through the hemisphere.',
  'Many commands for the {opposite} side of the body pass through its posterior limb on the way toward the brainstem.');
pair('White matter of @ cerebral hemisphere',links,'brain',
  'Contains nerve fibers that carry signals between separated regions.',
  'Some fibers connect nearby folds. Others travel across the hemispheres or descend to deeper structures.');
add('Corpus callosum',links,'call',
  'The largest bundle of nerve fibers connecting the two cerebral hemispheres.',
  'Coordinating both hands can draw on signals exchanged between motor areas across this bridge.');
add('Anterior commissure',links,'ac',
  'Carries signals across the midline, including connections between temporal regions.',
  'This smaller crossing lies below the front of the corpus callosum. Many of its fibers come from the lower temporal cortex.');
add('Posterior commissure',links,'post',
  'Carries crossing fibers that help coordinate eye movements.',
  'Some pathways involved in looking upward pass through this bundle near the upper end of the cerebral aqueduct.');

add('Cerebellum',motor,'brain',
  'Helps time and coordinate movements and maintain balance.',
  'As you reach, it contributes to adjustments that keep your hand on course. It also supports learning through practice.');
add('Midbrain',stem,'brain',
  'Connects movement circuits with visual and auditory responses.',
  'Its upper and lower colliculi help process cues that can direct attention or orient the head.');
add('Peduncle of midbrain',stem,'mc',
  'Carries descending signals from the cerebral cortex through the midbrain.',
  'Motor fibers pass here after the internal capsule and continue into the pons.');
add('Interpeduncular fossa',stem,'mid',
  'A surface landmark between the two cerebral peduncles.',
  'The oculomotor nerves emerge near this hollow. The hollow itself is a space between structures.');
add('Pons',stem,'brain',
  'Bridges the midbrain and medulla and helps coordinate several facial functions.',
  'Cranial nerve circuits here contribute to blinking, chewing, facial expression and balance.');
add('Medulla oblongata',stem,'brain',
  'Helps regulate breathing, heart rate and blood pressure.',
  'The medulla also coordinates parts of the swallowing and coughing reflexes where the brainstem meets the spinal cord.');

add('Hypothalamus',hormones,'hyp',
  'Helps regulate temperature, hunger, thirst and hormone release.',
  'It can coordinate body responses through autonomic nerves and signals to the pituitary gland.');
add('Pituitary gland',hormones,'pit',
  'Releases hormones that influence growth, thyroid activity and water balance.',
  'Its front lobe makes several hormones. Its back lobe releases hormones made in the hypothalamus.');
add('Tuber cinereum',hormones,'pit',
  'Forms part of the hypothalamic floor above the pituitary stalk.',
  'At the median eminence, hypothalamic signals enter small blood vessels that lead to the front of the pituitary.');
add('Lamina terminalis',hormones,'lamina',
  'A landmark at the front of the third ventricle near circuits that regulate thirst.',
  'Nearby cells respond to changes in blood concentration and help trigger drinking and water conservation.');
add('Pineal body',hormones,'pineal',
  'Releases melatonin to help signal biological night.',
  'Light information reaches the body clock through the eyes. In darkness the pineal gland normally releases more melatonin.');

add('Choroid plexus of cerebral hemisphere',fluid,'vent',
  'Produces much of the fluid inside the lateral ventricles.',
  'Specialized cells transfer water and selected substances from the blood to form cerebrospinal fluid.');
pair('lateral ventricle',fluid,'vent',
  'A curved space containing cerebrospinal fluid inside a cerebral hemisphere.',
  'Fluid can travel from here through an opening called the interventricular foramen into the third ventricle.');
add('Interventricular foramen',fluid,'vent',
  'An opening connecting a lateral ventricle with the third ventricle.',
  'Also called the foramen of Monro. There is an opening on each side of the midline.');
add('Third ventricle',fluid,'vent',
  'A narrow fluid space between the two sides of the diencephalon.',
  'Fluid arriving from the lateral ventricles can continue toward the fourth ventricle through the cerebral aqueduct.');
add('Cerebral aqueduct',fluid,'vent',
  'A narrow fluid channel through the midbrain.',
  'It connects the third and fourth ventricles. This passage contains fluid, separate from the surrounding brain tissue.');
add('Fourth ventricle',fluid,'vent',
  'A fluid space between the brainstem and the cerebellum.',
  'Openings here allow cerebrospinal fluid to reach the spaces around the brain and spinal cord.');
add('Central canal of spinal cord',fluid,'canal',
  'A narrow developmental channel that continues from the fourth ventricle.',
  'Much of the canal commonly closes in adults. This model shows a short segment near the brainstem.');

pair('thalamus',senses,'thalamus',
  'Routes and adjusts many sensory and motor signals exchanged with the cortex.',
  'Different groups of cells specialize in touch, vision, hearing and other functions. The cortex also sends signals back.');
pair('optic nerve',senses,'optic',
  'Carries visual signals from one retina toward the brain.',
  'Each nerve contains information from both halves of the visual scene until the fibers reach the optic chiasm.');
add('Optic chiasm',senses,'optic',
  'A junction where some visual fibers cross to the other side.',
  'Fibers from the nasal half of each retina cross here. Fibers from the temporal half stay on the same side.');
pair('optic tract',senses,'optic',
  'Carries visual information from both eyes after the optic chiasm.',
  'This tract represents the {opposite} half of the visual scene. Most of its fibers travel toward the lateral geniculate body.');
pair('lateral geniculate body',senses,'optic',
  'A visual relay within the thalamus.',
  'Receives signals for the {opposite} half of the visual field and sends them through the optic radiation to visual cortex.');
pair('superior colliculus',senses,'sup',
  'Helps direct attention and rapid eye movements toward events.',
  'A sudden flash can prompt a quick shift of gaze. Deeper layers also combine clues from sound and touch.');
pair('Brachium of @ superior colliculus',links,'brach',
  'A bundle carrying visual signals toward the superior colliculus.',
  'This branch from the visual pathway helps route information to midbrain circuits that orient the eyes.');
pair('inferior colliculus',senses,'inferior',
  'Combines sound signals arriving through several brainstem pathways.',
  'It helps process timing and location cues before signals continue toward the auditory thalamus.');
pair('Brachium of @ inferior colliculus',links,'brach',
  'Carries sound signals from the inferior colliculus to the auditory thalamus.',
  'This short bundle links the midbrain to the medial geniculate body, one step before auditory cortex.');
pair('medial geniculate body',senses,'auditory',
  'A thalamic relay for sound on the way to auditory cortex.',
  'Much of its input comes from the inferior colliculus. Its output reaches the temporal lobe.');

pair('ophthalmic nerve',orbit,'opht',
  'Carries sensation from the upper face, cornea and parts of the nose.',
  'This division of the trigeminal nerve detects corneal irritation. The facial nerve helps close the eyelids in response.');
pair('frontal nerve',orbit,'opht',
  'Carries sensation from the forehead, upper eyelid and scalp.',
  'Inside the eye socket it divides into the supraorbital and supratrochlear nerves.');
pair('supra-orbital nerve',orbit,'opht',
  'Carries sensation from the forehead and front of the scalp.',
  'It reaches the skin through a notch or opening in the upper rim of the eye socket.');
pair('supratrochlear nerve',orbit,'opht',
  'Carries sensation from the inner forehead and upper eyelid.',
  'This branch of the frontal nerve runs closer to the midline than the supraorbital nerve.');
pair('lacrimal nerve',orbit,'opht',
  'Carries sensation from the tear gland and outer upper eyelid.',
  'Fibers that stimulate tear production can travel along this nerve for part of their route.');
pair('nasociliary nerve',orbit,'opht',
  'Carries sensory signals from the eye, nose and nearby sinuses.',
  'Its long ciliary branches help carry corneal sensations that can trigger blinking.');
pair('anterior ethmoidal nerve',orbit,'opht',
  'Carries sensation from parts of the nasal cavity and nearby sinuses.',
  'Its course connects the inner wall of the eye socket with the upper nasal cavity.');
pair('posterior ethmoidal nerve',orbit,'opht',
  'Carries sensory signals from sinus lining behind the nasal cavity.',
  'This small branch can supply the sphenoid sinus. Its presence and course vary among people.');
pair('infratrochlear nerve',orbit,'opht',
  'Carries sensation near the inner corner of the eye.',
  'Its branches reach the bridge of the nose and tissue along the inner eyelids.');
pair('long ciliary nerve',orbit,'opht',
  'Carries sensation from the cornea and other parts of the eye.',
  'Some fibers traveling this route also help widen the pupil in dim light.');
pair('ciliary ganglion',orbit,'ciliary',
  'Relays automatic signals that constrict the pupil and adjust near focus.',
  'Nerve cells here receive input from the oculomotor nerve. Their output reaches the eye through short ciliary nerves.');
pair('Communicating branch of @ nasociliary nerve with @ ciliary ganglion',orbit,'ciliary',
  'Provides a sensory connection between the nasociliary nerve and ciliary ganglion.',
  'Sensory fibers pass through the ganglion without making a relay there.');
add('Short ciliary nerve',orbit,'ciliary',
  'Carries signals between the ciliary ganglion and the eye.',
  'Some fibers constrict the pupil or adjust the lens for near focus. Other fibers carry sensation.');
pair('Superior branch of @ oculomotor nerve',orbit,'oculomotor',
  'Helps lift the upper eyelid and move the eye upward.',
  'This branch supplies the muscle that raises the eyelid and the superior rectus muscle.');
pair('Inferior branch of @ oculomotor nerve',orbit,'oculomotor',
  'Supplies three eye muscles and carries automatic signals toward the ciliary ganglion.',
  'Its motor branches reach the medial rectus, inferior rectus and inferior oblique muscles.');
pair('trochlear nerve',orbit,'extraocular',
  'Activates the superior oblique muscle of the eye.',
  'This muscle helps turn the top of the eye inward and look down when the eye points toward the nose.');
