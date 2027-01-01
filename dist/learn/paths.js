// Steps select anatomical landmarks. They do not encode axons, timing or diagnostic findings.
// Additional evidence and the conventions for laterality are recorded in docs/learn/paths.md.
const book=(label,id)=>({label,url:'https://www.ncbi.nlm.nih.gov/books/NBK'+id+'/'})
const heart=url=>'https://www.nhlbi.nih.gov/health/heart/'+url
const digestion={label:'NIDDK · Digestion',url:'https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works'}
export const pathRefs={
 vision:book('NCBI · Visual pathway',553189),
 movement:book('NCBI · Motor pathways',535423),
 memory:book('NCBI · Hippocampus',575732),
 csf:book('NCBI · Brain ventricles',11083),
 hearing:book('NCBI · Auditory pathway',532311),
 stress:{label:'Human stress hormones',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC13553141/'},
 temperature:book('NCBI · Body temperature',507838),
 sleep:book('NCBI · The body clock',546664),
 pupil:book('NCBI · Pupil reflex',553169),
 circulation:{label:'NHLBI · Blood flow',url:heart('blood-flow')},
 valves:{label:'NHLBI · The heartbeat',url:heart('heart-beats')},
 breath:{label:'NHLBI · Gas exchange',url:'https://www.nhlbi.nih.gov/health/lungs/breathing-benefits'},
 digestion,
 bile:book('NCBI · Bile',542254),
 insulin:book('NCBI · Insulin',525983),
 urine:{label:'NIDDK · Urinary tract',url:'https://www.niddk.nih.gov/health-information/urologic-diseases/urinary-tract-how-it-works'},
 immunity:book('NCBI · Immune organs',279395),
 swallowing:digestion,
 tears:book('NCBI · Tear drainage',531487),
 focus:{label:'National Eye Institute',url:'https://www.nei.nih.gov/eye-health-information/healthy-vision/how-eyes-work'}
}
const route=(id,kind,title,summary,steps)=>({id,kind,title,summary,steps,ref:id})
export const paths=[
 route('vision','brain','Seeing an object','Follow a signal from the left eye to the right visual cortex.',[
  ['Left retina','Detect light','Imagine a light to your left. In your left eye, its image falls on the side of the retina nearest your nose.'],
  ['Left optic nerve','Carry the signal','Cells that detect light start the response. Retinal output cells send electrical signals along the optic nerve.'],
  ['Optic chiasm','Cross the midline','Fibers from the nasal half of each retina cross here. Other fibers stay on their original side.'],
  ['Right optic tract','Combine two views','This tract carries information about the left half of the visual field from both eyes.'],
  ['Right lateral geniculate body','Relay in the thalamus','Many fibers reach this relay in the thalamus. Its neurons send visual signals through a broad fan of fibers called the optic radiations.'],
  ['Right occipital lobe','Map the scene','The primary visual cortex at the back of the brain maps the left visual field. Other regions help recognize the object.']
 ]),
 route('movement','brain','Moving your thumb','Trace one voluntary command from cortex to hand.',[
  ['Left precentral gyrus','Start a movement','Touch your right thumb to your little finger. The left motor cortex helps direct the fine movements of your right hand.'],
  ['Left internal capsule','Gather the fibers','Many fibers carrying movement commands converge in a narrow band of white matter called the internal capsule.'],
  ['Peduncle of midbrain','Enter the brainstem','The fibers descend through the front of the midbrain in a bundle called a cerebral peduncle.'],
  ['Pons','Pass through the pons','The descending fibers pass in smaller bundles between other fibers and groups of nerve cells in the pons.'],
  ['Medulla oblongata','Change sides','Most of these fibers cross near the bottom of the medulla. They continue down the opposite side of the spinal cord.'],
  ['Right opponens pollicis','Turn the thumb','Spinal motor neurons send signals through the median nerve to this muscle. It helps turn the thumb across the palm.']
 ]),
 route('memory','brain','Remembering a place','Explore one circuit involved in recalling an experience.',[
  ['Left hippocampus','Link an event to a place','Picture where you parked a bicycle. The hippocampus helps bind what happened to its context. Both sides contribute to memory.'],
  ['Left fornix of forebrain','Follow a curved bundle','The fornix carries signals between the hippocampus and other regions. One branch reaches the mammillary bodies.'],
  ['Mammillary body','Connect to the thalamus','These small structures beneath the brain contribute to memory. A bundle of fibers links them to the front of the thalamus.'],
  ['Left thalamus','Relay a memory signal','The anterior nuclei inside the thalamus communicate with the cingulate cortex. The highlight shows the larger thalamus.'],
  ['Left cingulate gyrus','Complete the circuit','Connections through the cingulate region lead back toward the hippocampus. Remembering draws on many interacting brain regions.']
 ]),
 route('csf','brain','Brain fluid circulation','Explore the cavities that carry cerebrospinal fluid.',[
  ['Choroid plexus of cerebral hemisphere','Make fluid','Specialized tissue in the ventricles makes most of the cerebrospinal fluid that surrounds the brain and spinal cord.'],
  ['Left lateral ventricle','Enter a side chamber','Each hemisphere contains a curved fluid space. Follow the fluid from the left one toward the midline.'],
  ['Interventricular foramen','Pass through an opening','A small opening connects each lateral ventricle to the third ventricle.'],
  ['Third ventricle','Reach the midline','This narrow cavity sits between the two halves of the thalamus. Fluid continues toward the midbrain.'],
  ['Cerebral aqueduct','Follow a narrow channel','The cerebral aqueduct runs through the midbrain and joins the third and fourth ventricles.'],
  ['Fourth ventricle','Reach the outer spaces','Openings from the fourth ventricle let fluid circulate around the brain and spinal cord.']
 ]),
 route('hearing','brain','Locating a sound','See how the brain compares signals from two ears.',[
  ['Pons','Compare arrival times','A sound on the left reaches your left ear first. Brainstem circuits near the base of the pons compare the two arrival times.'],
  ['Left inferior colliculus','Combine sound cues','Auditory pathways reach both sides of the midbrain. This pair of structures helps combine cues about sounds and their locations.'],
  ['Left medial geniculate body','Relay toward the cortex','This auditory relay in the thalamus receives information from the inferior colliculus and sends it to the temporal lobe.'],
  ['Posterior part of left superior temporal gyrus','Interpret patterns','The upper temporal region, shown here in part, helps process sound. Auditory cortex on both sides contributes to what you hear.']
 ]),
 route('stress','brain','Responding to stress','Track the slower hormonal response to a challenge.',[
  ['Hypothalamus','Signal a challenge','A stressful event can prompt the hypothalamus to release a messenger called CRH into small blood vessels leading to the pituitary.'],
  ['Pituitary gland','Send a hormone','Cells in the front of this gland respond by releasing ACTH, a hormone that travels through the bloodstream.'],
  ['Left adrenal gland','Release cortisol','ACTH stimulates the outer layer of both adrenal glands to make cortisol. This hormone helps adjust how the body uses energy.'],
  ['Pituitary gland','Limit the response','Rising cortisol helps reduce further ACTH release. This feedback also acts on the hypothalamus.']
 ]),
 route('temperature','brain','Staying warm','Compare the responses to cold and heat.',[
  ['Skin','Sense a change','Step into cold air. Temperature sensors in your skin send signals toward the brain before your core temperature changes much.'],
  ['Hypothalamus','Coordinate a response','The hypothalamus integrates information from the skin and deeper tissues. In the cold, it helps trigger responses that conserve or produce heat.'],
  ['Left rectus femoris','Generate heat','Shivering is a series of involuntary skeletal muscle contractions that release heat. This thigh muscle is one example of skeletal muscle.'],
  ['Skin','Cool down again','When the body gets too warm, more blood can flow near the skin. Evaporating sweat carries heat away.']
 ]),
 route('sleep','brain','Setting the body clock','Follow daylight signals that help set sleep timing.',[
  ['Left retina','Measure ambient light','Special retinal cells respond to environmental light, even when you are not trying to identify an object.'],
  ['Left optic nerve','Carry a timing cue','Their fibers travel with other retinal signals in the optic nerve. Some branch toward the brain’s timekeeping system.'],
  ['Hypothalamus','Set a daily rhythm','Light helps reset a small clock in the hypothalamus called the suprachiasmatic nucleus. The highlight shows its surrounding region.'],
  ['Pineal body','Signal the night','Through several nerve relays, this clock influences melatonin release. Levels usually rise at night and help signal the timing of sleep.']
 ]),
 route('pupil','brain','The pupil reflex','Why light entering one eye can narrow both pupils.',[
  ['Left retina','Sense brighter light','As the light grows brighter in one eye, retinal cells send a stronger light signal toward the brain.'],
  ['Left optic nerve','Share the sensory route','This information travels along the optic nerve. Some fibers continue through the optic tract to a reflex center in the midbrain.'],
  ['Midbrain','Reach both sides','The reflex center signals both sides of the midbrain. This helps explain why the other pupil can also narrow.'],
  ['Right ciliary ganglion','Relay behind the eye','On the right side, signals travel with the third cranial nerve and pass to another neuron in this small bundle of nerve cells.'],
  ['Right iris','Narrow the pupil','Short ciliary nerves activate a ring of muscle in the iris. The opening narrows and less light enters the eye.']
 ]),
 route('circulation','body','A trip through the heart','Follow blood through four chambers and the lungs.',[
  ['Right atrium','Return to the heart','Blood returning from the body enters the right atrium through large veins. It has delivered some of its oxygen to the tissues.'],
  ['Right ventricle','Pump toward the lungs','Blood fills the right ventricle through the tricuspid valve. When the ventricle contracts, blood exits through the pulmonary valve.'],
  ['Pulmonary trunk','Divide the flow','The pulmonary trunk divides into two main arteries. Follow the branch toward the left lung.'],
  ['Left lung','Exchange gases','In tiny blood vessels around the air sacs, blood releases carbon dioxide and picks up oxygen. The same exchange happens on the right.'],
  ['Left atrium','Receive oxygenated blood','Pulmonary veins return blood from the lungs to the left atrium. It passes through the mitral valve into the left ventricle.'],
  ['Left ventricle','Supply the body','The muscular left ventricle contracts and drives blood through the aortic valve.'],
  ['Ascending aorta','Enter the circulation','From here, branches of the aorta carry oxygenated blood toward the heart muscle, brain and other organs.']
 ]),
 route('valves','body','Inside a heartbeat','Connect the sounds of a heartbeat to its valves.',[
  ['Right atrium','Fill the chambers','As the ventricles relax, blood flows in from the atria. The atria then contract to complete filling.'],
  ['Tricuspid valve','Close on the right','As pressure rises in the right ventricle, the tricuspid valve shuts to keep blood from flowing back into the right atrium.'],
  ['Mitral valve','Hear the first sound','At about the same time on the left, the mitral valve shuts. Closure of these two valves contributes to the first heart sound, “lub.”'],
  ['Pulmonary valve','Open the lung outlet','Once the right ventricle generates enough pressure, its outlet valve opens and blood moves toward the lungs.'],
  ['Aortic valve','Hear the second sound','On the left, blood exits through the aortic valve. As the ventricles relax, both outlet valves close, producing the second sound, “dub.”']
 ]),
 route('breath','body','Taking a breath','Follow air into the lungs and oxygen into blood.',[
  ['Diaphragm','Expand the chest','When the diaphragm contracts, it moves down. This creates more space in the chest and helps draw air into the lungs.'],
  ['Trachea','Travel down the windpipe','Air moves through the trachea. Rings of cartilage help keep this airway open.'],
  ['Bronchial tree','Follow the branches','The two main bronchi divide again and again into smaller airways. These eventually lead to tiny air sacs called alveoli.'],
  ['Right lower lung lobe','Exchange gases','In this lobe and throughout both lungs, oxygen crosses from air sacs into the blood. Carbon dioxide moves in the other direction.'],
  ['Diaphragm','Breathe out','During a quiet breath out, the diaphragm relaxes and rises. The lungs recoil and push air carrying carbon dioxide back out.']
 ]),
 route('digestion','body','From food to fuel','Trace a bite of bread through the digestive tract.',[
  ['Lower teeth','Break up a bite','Chewing tears bread into smaller pieces. Enzymes in saliva begin breaking its starch into smaller sugars.'],
  ['Esophagus','Move the food','A coordinated wave of muscle contractions called peristalsis pushes the swallowed bite toward the stomach.'],
  ['Stomach','Mix and release','Stomach muscles mix food with acid and enzymes. Small portions of this mixture pass into the small intestine.'],
  ['Duodenum','Add digestive juices','In this first part of the small intestine, pancreatic juice helps break down starches, proteins and fats. Bile helps disperse fats.'],
  ['Jejunum','Absorb nutrients','The lining of the small intestine absorbs many nutrients. Simple sugars such as glucose enter the blood.'],
  ['Hepatic portal vein','Reach the liver','Blood from the digestive tract carries many absorbed nutrients through this vein to the liver for processing.'],
  ['Liver','Store some fuel','The liver can store some of the incoming glucose as glycogen. Between meals it helps maintain blood glucose.']
 ]),
 route('bile','body','Digesting fats','Follow bile from production to release after a meal.',[
  ['Liver','Make bile','Liver cells continuously make bile. Its bile salts help the intestine handle fats.'],
  ['Intrahepatic bile ducts','Collect bile','Tiny channels collect bile inside the liver. They join into larger ducts leading toward the right and left hepatic ducts.'],
  ['Common hepatic duct','Join two routes','The right and left hepatic ducts meet here. Between meals, some bile travels through the cystic duct into the gallbladder.'],
  ['Gallbladder','Concentrate bile','The gallbladder removes water from stored bile. When fat enters the small intestine, a hormone prompts the gallbladder to contract.'],
  ['Cystic duct','Reverse direction','Bile now leaves the gallbladder through the same cystic duct and continues down the common bile duct.'],
  ['Duodenum','Disperse droplets','Bile salts help break large fat droplets into smaller ones. This gives digestive enzymes more surface to work on.']
 ]),
 route('insulin','body','After a meal','See how insulin directs glucose into use and storage.',[
  ['Small intestine','Absorb sugars','Digesting carbohydrates releases simple sugars. As glucose passes from the intestine into the blood, blood glucose rises.'],
  ['Pancreas','Release insulin','Clusters of cells in the pancreas contain beta cells. They respond to rising glucose by releasing insulin into the blood.'],
  ['Right rectus femoris','Take up glucose','Insulin helps muscle cells bring glucose inside. A thigh muscle like this one can use it for energy or store it as glycogen.'],
  ['Liver','Balance the supply','At the same time, insulin encourages the liver to make glycogen and reduces the amount of glucose it releases into the blood.']
 ]),
 route('urine','body','Making urine','Follow filtration, storage and release.',[
  ['Left renal artery','Deliver blood','This artery brings blood from the abdominal aorta to the left kidney. Both kidneys work in parallel.'],
  ['Left kidney','Filter and recover','Tiny units called nephrons filter fluid from the blood, then take back much of the water and useful substances. The fluid left becomes urine.'],
  ['Left ureter','Move urine','Waves of muscle contraction move urine through this narrow tube toward the bladder.'],
  ['Urinary bladder','Store urine','As the bladder fills, its muscular wall stretches. Nerve signals help you sense the need to urinate.'],
  ['Urethra','Empty the bladder','During urination, the bladder muscle contracts and outlet muscles relax, allowing urine to leave through the urethra.']
 ]),
 route('immunity','body','Defending the body','Compare four places where immune defenses work.',[
  ['Skin','Block entry','The skin provides a physical barrier. Immune cells in the skin also help recognize invaders.'],
  ['Thymus','Train immune cells','In a different part of the body, immature T cells from bone marrow mature in the thymus. This organ is especially active in childhood.'],
  ['Spleen','Monitor blood','The spleen filters blood. Here immune cells can recognize germs and help organize a response.'],
  ['Small intestine','Guard a large surface','Immune tissue along the intestinal lining samples material from the gut and helps defend this large surface.']
 ]),
 route('swallowing','body','Swallowing safely','Discover how a swallow protects the airway.',[
  ['Tongue','Push the bite back','The tongue forms chewed food into a soft mass and pushes it toward the throat.'],
  ['Epiglottis','Protect the airway','As you swallow, the epiglottis folds over the entrance to the voice box. Other muscles also help close the airway as breathing briefly pauses.'],
  ['Left inferior pharyngeal constrictor','Squeeze the throat','Muscles on both sides of the throat contract in sequence. This lower constrictor helps propel food toward the esophagus.'],
  ['Esophagus','Continue to the stomach','The upper entrance opens to admit the bite. Waves of muscle contraction carry it down the esophagus.'],
  ['Stomach','Receive the bite','A ring of muscle at the lower end of the esophagus relaxes to let food into the stomach, then closes again.']
 ]),
 route('tears','body','Where tears go','Follow a tear from its gland to the nose.',[
  ['Left lacrimal gland','Make the watery layer','The lacrimal gland above the eye supplies much of the watery part of your tears.'],
  ['Left cornea','Spread a thin film','Each blink spreads tears across the cornea. This smooth, moist surface helps you see clearly.'],
  ['Left lacrimal canaliculus','Drain the surface','Small openings near the inner corners of the eyelids lead into tiny drainage channels called canaliculi.'],
  ['Left lacrimal sac','Collect the tears','The channels carry tears to a small collecting sac next to the nose.'],
  ['Left nasolacrimal duct','Drain into the nose','Tears descend from the sac into the nasal cavity. This connection helps explain why your nose can run when you cry.']
 ]),
 route('focus','body','How the eye focuses','Trace incoming light from the cornea to the retina.',[
  ['Right cornea','Bend the light','The curved, clear cornea bends light as it enters the eye.'],
  ['Right iris','Adjust the opening','Light passes through the pupil, the opening in the colored iris. The iris changes its size to regulate how much light gets in.'],
  ['Right lens','Adjust the focus','The lens changes shape to help focus at different distances. It becomes rounder when you look at a nearby word.'],
  ['Right vitreous body','Cross the eye','Light travels through the clear gel filling most of the space between the lens and the retina.'],
  ['Right retina','Convert light to signals','Photoreceptors in the retina respond to the focused light. Retinal circuits turn this pattern into signals the optic nerve carries to the brain.']
 ])
]
