// Public educational references only. The model does not simulate patient physiology.
export const organRefs = {
  blood: {label:'NHLBI · Blood flow',url:'https://www.nhlbi.nih.gov/health/heart/blood-flow'},
  heart: {label:'Oregon State · Heart anatomy',url:'https://open.oregonstate.education/anatomy2e/chapter/heart-anatomy/'},
  routes: {label:'Oregon State · Circulatory pathways',url:'https://open.oregonstate.education/anatomy2e/chapter/circulatory-pathways/'},
  burn: {label:'Oregon State · Breathing',url:'https://open.oregonstate.education/anatomy2e/chapter/process-of-breathing/'},
  lungs: {label:'NHLBI · The respiratory system',url:'https://www.nhlbi.nih.gov/health/lungs/respiratory-system'},
  alveoli: {label:'NCI · Airway branches',url:'https://training.seer.cancer.gov/anatomy/respiratory/passages/bronchi.html'},
  pulVeins: {label:'NCBI · Pulmonary veins',url:'https://ncbi.nlm.nih.gov/sites/books/NBK545205/'},
  air: {label:'Oregon State · Respiratory structures',url:'https://open.oregonstate.education/anatomy2e/chapter/organs-structures-respiratory-system/'},
  voice: {label:'NCBI · Laryngeal muscles',url:'https://www.ncbi.nlm.nih.gov/books/NBK545265/'},
  thorax: {label:'NCBI · Chest muscles',url:'https://www.ncbi.nlm.nih.gov/sites/books/NBK538321/'},
  larynx: {label:'NCI · Larynx and trachea',url:'https://training.seer.cancer.gov/anatomy/respiratory/passages/larynx.html'},
  gut: {label:'NIDDK · Digestion',url:'https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works'},
  mouth: {label:'Oregon State · Mouth and swallowing',url:'https://open.oregonstate.education/anatomy2e/chapter/mouth-pharynx-esophagus/'},
  liver: {label:'Oregon State · Digestive glands',url:'https://open.oregonstate.education/anatomy2e/chapter/accessory-organs-digestion/'},
  segments: {label:'Clinical Liver Disease · Liver anatomy',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC6448666/'},
  ducts: {label:'NCI · Liver and gallbladder',url:'https://training.seer.cancer.gov/biliary/anatomy/liver.html'},
  bowel: {label:'NCI · Intestines',url:'https://training.seer.cancer.gov/anatomy/digestive/regions/intestine.html'},
  ileum: {label:'Cleveland Clinic · Ileum',url:'https://my.clevelandclinic.org/health/body/ileum'},
  jejunum: {label:'Cleveland Clinic · Jejunum',url:'https://my.clevelandclinic.org/health/body/jejunum'},
  colon: {label:'NCI · Colon and rectum',url:'https://training.seer.cancer.gov/colorectal/anatomy/'},
  taenia: {label:'NCBI · Colon muscle anatomy',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC10163679/'},
  appendix: {label:'Cleveland Clinic · Appendix',url:'https://my.clevelandclinic.org/health/body/appendix'},
  adrenal: {label:'NCI · Adrenal gland',url:'https://training.seer.cancer.gov/anatomy/endocrine/glands/adrenal.html'},
  pituitary: {label:'Cleveland Clinic · Pituitary gland',url:'https://my.clevelandclinic.org/health/body/21459-pituitary-gland'},
  urine: {label:'NIDDK · Urinary tract',url:'https://www.niddk.nih.gov/health-information/urologic-diseases/urinary-tract-how-it-works'},
  kidney: {label:'NIDDK · Kidneys',url:'https://www.niddk.nih.gov/health-information/kidney-disease/kidneys-how-they-work'},
  spleen: {label:'NCI · Spleen',url:'https://training.seer.cancer.gov/anatomy/lymphatic/components/spleen.html'},
  thymus: {label:'NCI · Thymus',url:'https://training.seer.cancer.gov/anatomy/lymphatic/components/thymus.html'},
  eye: {label:'NEI · How the eyes work',url:'https://www.nei.nih.gov/eye-health-information/healthy-vision/how-eyes-work'},
  eyeParts: {label:'NEI · Parts of the eye',url:'https://www.nei.nih.gov/eye-health-information/healthy-vision/nei-for-kids/about-eye'},
  tears: {label:'Cleveland Clinic · Tear system',url:'https://my.clevelandclinic.org/health/body/24415-lacrimal-apparatus'},
  drain: {label:'NCBI · Tear ducts',url:'https://www.ncbi.nlm.nih.gov/sites/books/NBK531487/'},
  testis: {label:'NCI · Testis',url:'https://training.seer.cancer.gov/testicular/anatomy/review.html'},
  maleDuct: {label:'NCI · Duct system',url:'https://training.seer.cancer.gov/anatomy/reproductive/male/duct.html'},
  glands: {label:'NCI · Reproductive glands',url:'https://training.seer.cancer.gov/anatomy/reproductive/male/glands.html'},
  skin: {label:'NCI · Skin',url:'https://training.seer.cancer.gov/melanoma/anatomy/'},
  biceps: {label:'NCBI · Biceps',url:'https://www.ncbi.nlm.nih.gov/books/NBK519538/'},
  triceps: {label:'NCBI · Triceps',url:'https://www.ncbi.nlm.nih.gov/books/NBK536996/'},
  shoulder: {label:'Cleveland Clinic · Deltoid',url:'https://my.clevelandclinic.org/health/body/21875-deltoid-muscles'},
  quad: {label:'Cleveland Clinic · Quadriceps',url:'https://my.clevelandclinic.org/health/body/22816-quad-muscles'},
  glutes: {label:'Cleveland Clinic · Gluteal muscles',url:'https://my.clevelandclinic.org/health/body/gluteal-muscles-glutes'},
  calf: {label:'Cleveland Clinic · Calf',url:'https://my.clevelandclinic.org/health/body/21662-calf-muscle'},
  chest: {label:'NCBI · Pectoral muscles',url:'https://www.ncbi.nlm.nih.gov/books/NBK545241/'}
};

export const organs = {};
function add(family,ref,name,role,detail){
  if(!organRefs[ref] || Object.hasOwn(organs,name))throw Error('Invalid anatomy record '+name);
  organs[name]={role,detail,family,ref};
}
const section=family=>(...fields)=>add(family,...fields);
const cardio=section('Cardiovascular'), digest=section('Digestive'), breath=section('Respiratory');
const sense=section('Senses'), urine=section('Urinary'), hormones=section('Endocrine');
const immune=section('Immune'), reproductive=section('Reproductive'), muscle=section('Muscular');

cardio('blood','Heart','The right side pumps blood to the lungs and the left side pumps it to the body.','Pressure changes open and close four valves, keeping blood moving forward with each beat.');
cardio('blood','Right atrium','Receives blood returning from the body.','Follow the two large veins into this space. Blood flows through the tricuspid valve to fill the right ventricle.');
cardio('blood','Right ventricle','Pumps blood to the lungs for gas exchange.','This chamber fills through the tricuspid valve. It empties through the pulmonary valve into the pulmonary trunk.');
cardio('blood','Left atrium','Receives blood carrying fresh oxygen from the lungs.','Pulmonary veins enter this chamber. The mitral valve opens as blood moves into the left ventricle.');
cardio('blood','Left ventricle','Pumps oxygenated blood out through the aortic valve.','This chamber must generate enough pressure to move blood around the body. Compare its thick muscle wall with the thinner right side.');
cardio('heart','Ventricular wall','The muscular wall of the lower chambers squeezes blood out of the heart.','The thicker left side generates higher pressure for the body. The thinner right side supplies the nearby lungs.');
cardio('heart','Right atrial wall','The right atrium contracts to finish filling the right ventricle.','Its thin muscle moves blood a short distance through the open tricuspid valve.');
cardio('heart','Left atrial wall','The left atrium contracts to finish filling the left ventricle.','Much of the blood passes through the open mitral valve before the atrial muscle contracts.');
cardio('heart','Tricuspid valve','Keeps blood from flowing back into the right atrium as the right ventricle contracts.','Three flaps meet under pressure. Tendinous cords keep them from swinging too far into the atrium.');
cardio('heart','Mitral valve','Lets blood pass from the left atrium into the left ventricle.','As the ventricle contracts, pressure presses two flaps together. Fine cords anchor the flaps to muscle inside the ventricle.');
cardio('heart','Pulmonary valve','Directs blood from the right ventricle into the pulmonary trunk.','Pressure pushes the flaps apart during ejection. As the ventricle relaxes, blood fills small pockets in the flaps and closes the valve.');
cardio('heart','Aortic valve','Guards the exit from the left ventricle to the aorta.','The valve opens when ventricular pressure exceeds aortic pressure. It closes as that pressure difference reverses.');
cardio('blood','Pulmonary trunk','Carries blood from the right ventricle toward both lungs.','After the pulmonary valve, this vessel divides into a right and a left pulmonary artery.');
cardio('blood','Superior vena cava','Returns blood from the head, arms and upper chest to the right atrium.','Follow this large vein to where it enters the heart from above.');
cardio('blood','Inferior vena cava','Returns blood from much of the body below the diaphragm.','The renal and hepatic veins empty here before blood travels up to the right atrium.');
cardio('heart','Coronary sinus','Collects blood that has passed through the heart muscle.','Several cardiac veins meet in this channel on the back of the heart. It drains into the right atrium.');
cardio('routes','Ascending aorta','Receives oxygenated blood from the left ventricle.','The coronary arteries branch near its root to supply the heart muscle itself.');
cardio('routes','Arch of aorta','Bends above the heart and gives off branches for the upper body.','Blood flows into arteries supplying the head, neck and arms. The rest continues down the chest.');
cardio('routes','Descending thoracic aorta','Carries blood down the chest alongside the spine.','Branches feed the chest wall and nearby organs. Beyond the diaphragm this vessel becomes the abdominal aorta.');
cardio('routes','Abdominal aorta','Sends blood to abdominal organs, the pelvis and legs.','Find the two renal arteries branching toward the kidneys. Farther down, the aorta divides into the common iliac arteries.');
cardio('routes','Celiac trunk','Supplies several upper abdominal organs from the aorta.','Branches run toward the stomach, liver and spleen.');
cardio('routes','Splenic artery','Carries oxygenated blood to the spleen.','It travels along the upper edge of the pancreas and gives off smaller branches along the way.');
cardio('routes','Common hepatic artery','Delivers oxygenated blood toward the liver and nearby digestive organs.','After giving off the gastroduodenal artery, it continues as the hepatic artery proper.');
cardio('routes','Hepatic artery proper','Supplies the liver with oxygenated blood.','Its branches travel into the liver alongside branches of the portal vein and the bile ducts.');
cardio('routes','Hepatic portal vein','Takes blood from digestive organs to the liver for processing.','After a meal, many absorbed sugars and amino acids travel this way before reaching the general circulation.');
cardio('routes','Splenic vein','Drains blood from the spleen toward the liver.','It joins the superior mesenteric vein behind the pancreas to form the portal vein.');
cardio('routes','Superior mesenteric artery','Supplies much of the small intestine and the first part of the large intestine.','Its branches fan out through the tissue supporting loops of bowel.');
cardio('routes','Inferior mesenteric artery','Supplies the later part of the large intestine.','Branches reach the descending and sigmoid colon and the upper rectum.');
cardio('routes','Superior mesenteric vein','Collects blood from much of the small intestine and part of the colon.','It carries absorbed nutrients toward the portal vein and liver.');
cardio('routes','Inferior mesenteric vein','Drains the lower part of the large intestine.','It usually joins the splenic vein on the way to the portal vein.');
for(const branch of ['Left','Middle','Right']){
  cardio('routes',branch+' hepatic vein','Drains blood from the liver into the inferior vena cava.','The portal vein brings blood into the liver. Hepatic veins carry it away after it has passed through liver tissue.');
}

breath('lungs','Left lung','Exchanges oxygen and carbon dioxide between air and blood.','The left lung has two lobes. The heart occupies part of the space along its inner edge.');
breath('lungs','Right lung','Moves oxygen into blood and carbon dioxide into the air you exhale.','Three lobes share this work. The right lung has a middle lobe between its upper and lower lobes.');
breath('alveoli','Bronchial tree','Divides the flow of air among branches in both lungs.','The main bronchi split into smaller airways. At the ends of the respiratory branches, tiny air sacs exchange gases with blood.');
breath('air','Trachea','Conducts air from the voice box to the main bronchi.','Cartilage rings hold this windpipe open. Tiny moving hairs sweep trapped particles toward the throat.');
breath('larynx','Epiglottis','Helps protect the entrance to the airway during swallowing.','As the voice box rises, this flexible flap folds over its opening. The vocal folds also close to help keep food out.');
breath('larynx','Thyroid cartilage','Shields the vocal folds at the front of the voice box.','Its front edge forms the Adam’s apple. The nearby thyroid gland is a separate organ.');
breath('larynx','Cricoid cartilage','Forms a firm ring at the base of the voice box.','It sits below the thyroid cartilage and above the first rings of the trachea.');
breath('burn','Diaphragm','Contracts and moves down to draw air into the lungs.','As the chest expands, pressure inside the lungs falls. When the diaphragm relaxes, the lungs recoil and air flows out.');
breath('burn','External intercostal muscle','Helps lift the ribs when you breathe in.','These muscles span neighboring ribs. They widen the chest while the diaphragm moves down.');
breath('thorax','Internal intercostal muscle','Helps control rib movement as breathing effort changes.','Fibers between the bony ribs can pull them down during forceful exhalation. Fibers between the cartilages can help lift them.');
breath('thorax','Innermost intercostal muscle','Works with nearby muscles to lower the ribs during forceful exhalation.','This deepest layer occupies part of the space between ribs. Quiet exhalation usually relies on elastic recoil.');
for(const [name,location] of [
  ['Right upper lung lobe','This lobe extends from the top of the right lung down to the horizontal fissure at the front.'],
  ['Right middle lung lobe','This small lobe lies between the horizontal and oblique fissures, mostly toward the front of the chest.'],
  ['Right lower lung lobe','This lobe occupies much of the back and base of the right lung, above the diaphragm.'],
  ['Left upper lung lobe','This lobe lies above and in front of the oblique fissure. Its lower projection sits alongside the heart.'],
  ['Left lower lung lobe','This lobe forms much of the back and base of the left lung. The diaphragm lies just below it.']
])breath('alveoli',name,'A branch of the airway brings air to this lobe for gas exchange.',location);

digest('mouth','Tongue','Moves food during chewing and pushes it toward the throat.','It gathers chewed food and saliva into a soft mass. Pressing against the roof of the mouth starts a swallow.');
digest('mouth','Esophagus','Moves swallowed food from the throat to the stomach.','Waves of muscle contraction squeeze behind each mouthful. A ring of muscle at the lower end relaxes to let it pass.');
digest('gut','Stomach','Stores food and churns it with acid and digestive enzymes.','Acid helps enzymes break down proteins. The stomach releases small amounts of this mixture into the duodenum.');
digest('gut','Small intestine','Completes much of digestion and absorbs most nutrients.','The duodenum receives digestive juices. The jejunum and ileum continue absorbing nutrients as the mixture travels along.');
digest('liver','Duodenum','Receives stomach contents, bile and pancreatic juice.','Bicarbonate in pancreatic juice helps neutralize stomach acid. Bile helps disperse fats so enzymes can reach them.');
digest('jejunum','Jejunum','Absorbs many products of digestion, including simple sugars and amino acids.','Folds and tiny projections called villi give the lining a large area for absorption.');
digest('ileum','Ileum','Absorbs remaining nutrients, including vitamin B12 in its final portion.','The last stretch also recovers bile salts so the liver can use them again. Its outlet leads into the large intestine.');
digest('bowel','Ileocecal junction','Regulates movement from the small intestine into the large intestine.','A valve here lets material enter the cecum and helps limit backward flow into the ileum.');
digest('appendix','Appendix','Houses immune tissue in a narrow pouch connected to the cecum.','Its lining brings immune cells into contact with material from the gut. Its full role is still being studied.');
digest('colon','Colon','Absorbs water and salts while waste becomes more solid.','Muscle contractions mix and move its contents. Gut bacteria break down some material that escaped earlier digestion.');
digest('colon','Ascending colon','Carries material upward from the cecum on the right side of the abdomen.','The colon absorbs water and salts as its contents travel toward the bend beneath the liver.');
digest('colon','Transverse colon','Moves material across the upper abdomen as water absorption continues.','Follow it from the bend near the liver on the right toward the spleen on the left.');
digest('colon','Descending colon','Carries more solid contents down the left side of the abdomen.','The bowel turns toward the sigmoid colon before reaching the rectum.');
digest('taenia','Taeniae coli','These three bands of smooth muscle run along the colon.','Their tension draws the bowel wall into a series of pouches called haustra.');
digest('gut','Rectum','Stores stool until it leaves the body.','As the wall stretches, nerve signals contribute to the urge to empty the bowel.');
digest('liver','Liver','Processes nutrients arriving from the gut and makes bile.','Blood arrives through the portal vein and hepatic artery. Bile leaves by a separate network of ducts.');
digest('segments','Caudate lobe of liver','This part of the liver processes blood and produces bile.','It sits toward the back of the liver beside the inferior vena cava. Small veins can drain directly into that vessel.');
for(const [name,location] of [
  ['Hepatovenous segment II','It occupies the upper part of the left lateral section.'],
  ['Hepatovenous segment III','It lies below segment II in the left lateral section.'],
  ['Hepatovenous segment IV','This is the medial section of the functional left liver, near the center of the organ.'],
  ['Hepatovenous segment V','It lies in the lower part of the right anterior section.'],
  ['Hepatovenous segment VIII','It lies above segment V in the right anterior section.'],
  ['Right posterior liver','This region lies toward the back of the right liver. The atlas groups this area into one selectable surface.']
])digest('segments',name,'This liver region processes nutrients and makes bile.',location+' Branches of the portal vein and hepatic artery bring it blood.');
digest('ducts','Intrahepatic bile ducts','Collect bile made by liver cells.','Small channels join inside the liver and feed the larger right and left hepatic ducts.');
digest('ducts','Common hepatic duct','Carries bile out of the liver.','The left and right hepatic ducts meet here. Beyond the junction with the cystic duct, bile flows through the common bile duct.');
digest('ducts','Cystic duct','Connects the gallbladder to the main bile pathway.','Bile can travel through this duct in either direction, entering the gallbladder for storage or leaving it after a meal.');
digest('liver','Gallbladder','Stores and concentrates bile between meals.','When fat enters the small intestine, the gallbladder can contract and send bile through the cystic duct.');
digest('liver','Pancreas','Makes digestive enzymes and hormones that regulate blood glucose.','Enzymes enter the small intestine through a duct. Other cells release insulin and glucagon directly into the blood.');
digest('liver','Pancreatic duct','Delivers pancreatic juice to the duodenum.','Its branches collect enzymes and bicarbonate from the pancreas. The main duct often joins the common bile duct near the intestine.');

hormones('pituitary','Pituitary gland','Releases hormones that guide growth, reproduction and other glands.','Signals from the hypothalamus regulate the pituitary. One of its hormones, ACTH, prompts the adrenal cortex to release cortisol.');
immune('thymus','Thymus','Supports the development of immune cells called T cells.','Developing T cells undergo selection here before they join the immune system elsewhere in the body.');
immune('spleen','Spleen','Filters blood and helps the immune system respond to foreign material.','Cells in the red pulp remove aging red blood cells. The white pulp contains immune cells that monitor the blood.');
urine('urine','Urinary bladder','Stores urine between trips to the bathroom.','Its muscular wall stretches as it fills. When you urinate, the wall contracts and the outlet relaxes.');
urine('urine','Urethra','Carries urine from the bladder to the outside of the body.','Muscles around the outlet help control when urine flows. In this male reference body, the tube passes through the prostate.');
reproductive('glands','Prostate','Adds fluid to semen as it passes into the urethra.','This gland sits just below the bladder and surrounds the upper part of the urethra.');
add('Integumentary','skin','Skin','Protects the body and helps regulate temperature.','The outer layer limits water loss. Sweat glands and blood vessels in deeper layers help the body release heat.');

for(const side of ['Left','Right']){
  const s=side.toLowerCase();
  const sideName=name=>side+' '+name;
  const valve=side==='Left'?'mitral':'tricuspid';
  cardio('heart',sideName('ventricular papillary muscles'),'Keep the '+valve+' valve flaps from turning inside out when the ventricle contracts.','These muscles tighten the cords attached to the valve. Blood pressure brings the flaps together.');
  cardio('blood',sideName('pulmonary artery'),'Carries blood from the heart to the '+s+' lung to pick up oxygen.','This artery branches alongside the airways. At the air sacs, oxygen enters tiny blood vessels and carbon dioxide leaves them.');
  cardio('pulVeins',sideName('superior pulmonary vein'),'Returns oxygenated blood from the '+s+' lung to the left atrium.',side==='Left'?'It usually drains the upper lobe, including the tongue shaped projection beside the heart.':'It usually drains both the upper and middle lobes. The pattern varies among people.');
  cardio('pulVeins',sideName('inferior pulmonary vein'),'Brings oxygenated blood from the lower lobe of the '+s+' lung to the left atrium.','Trace the vessel from the lung toward the back of the heart. Its blood will next pass through the mitral valve.');
  cardio('heart','Trunk of '+s+' coronary artery','Brings oxygenated blood to the heart muscle itself.','Its opening lies just above the aortic valve. Blood reaches the muscle through progressively smaller branches.');
  cardio('routes',sideName('common carotid artery'),'Carries blood up the neck to supply the head.','The internal carotid branch supplies parts of the brain and eye. The external carotid branch supplies much of the face and scalp.');
  cardio('routes',sideName('internal jugular vein'),'Returns blood from the brain and deeper parts of the head and neck.','It joins the subclavian vein near the collarbone to form the brachiocephalic vein.');
  cardio('routes',sideName('brachiocephalic vein'),'Returns blood from the '+s+' side of the head, neck and upper limb.','The two brachiocephalic veins meet to form the superior vena cava, which enters the right atrium.');
  cardio('routes',sideName('renal artery'),'Supplies the '+s+' kidney with blood for filtration.','Branches from the abdominal aorta divide into smaller vessels that feed the filtering units.');
  cardio('kidney',sideName('renal vein'),'Returns blood from the '+s+' kidney to the inferior vena cava.','Most water that the kidney filters returns to the blood. Urine leaves separately through the ureter.');
  cardio('routes',sideName('portal vein'),'Distributes blood from digestive organs to the '+s+' side of the liver.','Small branches deliver nutrients to liver tissue. Hepatic veins then collect the blood for its return to the heart.');
  cardio('routes','Trunk of '+s+' hepatic artery','Provides oxygenated blood to the '+s+' side of the liver.','This supply complements the blood entering through the portal vein.');
  breath('voice',sideName('vocal ligament'),'Supports the edge of the '+s+' vocal fold.','During speech, airflow sets the folds vibrating. Changing their tension helps change the pitch of your voice.');
  breath('voice',sideName('arytenoid cartilage'),'Moves the back of the '+s+' vocal fold.','Small muscles rotate and slide this cartilage to open the airway for breathing or bring the folds together for voice.');
  digest('mouth',sideName('sublingual gland'),'Adds slippery saliva beneath the tongue.','Its small ducts open into the floor of the mouth. Mucus in the saliva helps food move as you swallow.');
  digest('mouth',sideName('submandibular gland'),'Makes saliva that moistens food and helps begin starch digestion.','A duct runs forward from beneath the jaw and opens near the base of the tongue.');
  digest('ducts',sideName('hepatic duct'),'Collects bile from the '+s+' side of the liver.','The right and left hepatic ducts usually meet to form the common hepatic duct.');
  hormones('adrenal',sideName('adrenal gland'),'Makes hormones involved in stress responses and salt balance.','The outer layer releases cortisol and aldosterone. The inner region can release adrenaline during sudden exertion.');
  urine('kidney',sideName('kidney'),'Filters blood and adjusts how much water and salt the body retains.','Tiny filters pass fluid into tubules. The tubules return useful substances to the blood, leaving urine to enter the ureter.');
  urine('urine',sideName('ureter'),'Moves urine from the '+s+' kidney to the bladder.','Muscles in this narrow tube contract in waves. The two ureters fill the bladder, while a separate tube called the urethra empties it.');
  sense('eye',sideName('eye'),'Focuses incoming light and converts it into signals for the brain.','Follow light through the cornea, pupil and lens to the retina. The optic nerve carries the resulting signals toward the brain.');
  sense('eye',sideName('cornea'),'Bends light as it enters the eye.','This clear dome covers the iris and pupil. The lens works with it to focus light onto the retina.');
  sense('eyeParts',sideName('sclera'),'Forms a tough protective coat around the eye.','The white part you can see is a small portion of this coat. At the front it meets the transparent cornea.');
  sense('eye',sideName('iris'),'Adjusts how much light enters through the pupil.','In bright light, muscles in this colored ring narrow the opening. In dim light, the opening widens.');
  sense('eye',sideName('lens'),'Adjusts focus so light reaches the retina in a sharp image.','When you shift your gaze from the horizon to a nearby page, the lens normally becomes rounder.');
  sense('eye',sideName('retina'),'Turns light into electrical signals.','Light sensitive cells in this thin layer respond to a scene. Retinal circuits process those signals before they travel along the optic nerve.');
  sense('eyeParts',sideName('vitreous body'),'Fills the space behind the lens with clear gel.','Light passes through this gel on its way to the retina, which lines the back of the eye.');
  sense('tears',sideName('lacrimal gland'),'Produces the watery part of the tear film.','The gland sits above the outer corner of the eye. Blinking spreads tears over the cornea.');
  sense('drain',sideName('lacrimal canaliculus'),'Carries tears from the inner corner of the eyelids into the tear drainage system.','Tears enter tiny openings along the lid margins and pass through narrow channels to the lacrimal sac.');
  sense('drain',sideName('lacrimal sac'),'Collects tears near the inner corner of the eye.','The sac receives tears from the canaliculi and empties into the nasolacrimal duct.');
  sense('tears',sideName('nasolacrimal duct'),'Drains tears from the lacrimal sac into the nose.','This connection helps explain why your nose can run when you cry.');
  reproductive('testis',sideName('testis'),'Produces sperm and the hormone testosterone.','Sperm form in tiny coiled tubules and then enter the epididymis to mature.');
  reproductive('maleDuct',sideName('epididymis'),'Stores sperm while they mature.','This tightly coiled tube sits along the testis. Sperm pass from it into the deferent duct.');
  reproductive('maleDuct',sideName('deferent duct'),'Transports sperm from the epididymis toward the ejaculatory duct.','Also called the vas deferens, this tube uses smooth muscle contractions to move sperm.');
  reproductive('glands',sideName('seminal vesicle'),'Adds fluid containing fructose to semen.','Fructose supplies energy for sperm. A short duct joins the deferent duct to form an ejaculatory duct.');

  for(const head of ['Long','Short']){
    muscle('biceps',head+' head of '+s+' biceps brachii','Helps bend the elbow and turn the palm upward.','Both heads work together when you turn a key or lift a bowl with your palm facing up.');
  }
  for(const head of ['Long','Lateral','Medial']){
    muscle('triceps',head+' head of '+s+' triceps brachii','Helps straighten the elbow.','The three heads pull through a shared tendon at the elbow. You use them to push a door open.');
  }
  for(const [part,direction] of [['Clavicular','forward'],['Acromial','out to the side'],['Spinal','backward']]){
    muscle('shoulder',part+' part of '+s+' deltoid','Helps lift the upper arm '+direction+'.','The deltoid wraps over the shoulder. Its front, side and rear fibers pull the upper arm in different directions.');
  }
  for(const part of ['Abdominal','Clavicular','Sternocostal']){
    muscle('chest',part+' part of '+s+' pectoralis major','Helps draw the arm across the chest and turn it inward.','These fibers work with the rest of the chest muscle when you bring your arms together in a hug.');
  }
  for(const head of ['Lateral','Medial']){
    muscle('calf',head+' head of '+s+' gastrocnemius','Helps raise the heel as you push off the ground.','The two heads of this calf muscle pull through the Achilles tendon. They also help bend the knee.');
  }
  for(const name of ['vastus intermedius','vastus lateralis','vastus medialis','rectus femoris']){
    muscle('quad',sideName(name),'Works with the other quadriceps muscles to straighten the knee.',name==='rectus femoris'?'This muscle also crosses the hip. It helps lift the thigh when you step up onto a curb.':'As you walk down stairs, the quadriceps can stay active while lengthening to control how quickly your knee bends.');
  }
  muscle('glutes',sideName('gluteus maximus'),'Extends the hip to bring the thigh backward or raise the trunk.','It generates force as you rise from a chair or climb stairs.');
  for(const name of ['gluteus medius','gluteus minimus']){
    muscle('glutes',sideName(name),'Helps move the thigh outward and steady the pelvis.','When you stand on the '+s+' leg, this muscle helps keep the other side of the pelvis from dropping.');
  }
}
