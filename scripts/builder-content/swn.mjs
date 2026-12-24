/**
 * Stars Without Number Revised: what the Character Builder needs that the compendium did not
 * have. `add-builder-content.mjs` writes it into src/packs; see
 * builder-content.data.mjs for the format. Free edition only.
 *
 * The tables are the book's (p. 9-15, 25 and 239-243); every summary and note is our own words.
 */

// The d20 order of the book's background table.
const BACKGROUNDS = [
  {
    name: "Barbarian", page: 10,
    summary: "Raised somewhere with little technology and a lot of bloodshed, whether a fallen world or the bottom of a richer one.",
    free: "Survive", quick: ["Notice", "Any Combat"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Exert", "Any Skill"],
    learning: ["Any Combat", "Connect", "Exert", "Lead", "Notice", "Punch", "Sneak", "Survive"],
  },
  {
    name: "Clergy", page: 10,
    summary: "An ordained or vowed member of a religion, from parish priest to cloistered monk.",
    free: "Talk", quick: ["Perform", "Know"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Connect", "Know", "Lead", "Notice", "Perform", "Talk", "Talk"],
  },
  {
    name: "Courtesan", page: 11,
    summary: "Made a living from companionship and pleasure, anywhere from the street to the salons of the rich.",
    free: "Perform", quick: ["Notice", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Physical", "Connect", "Any Skill"],
    learning: ["Any Combat", "Connect", "Exert", "Notice", "Perform", "Survive", "Talk", "Trade"],
  },
  {
    name: "Criminal", page: 11,
    summary: "Lived outside the law as a thief, smuggler, forger, spy or worse.",
    free: "Sneak", quick: ["Connect", "Talk"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Any Combat", "Connect", "Notice", "Program", "Sneak", "Talk", "Trade"],
  },
  {
    name: "Dilettante", page: 11,
    summary: "Drifted through hobbies, parties and travel on someone's fortune, which has now run dry.",
    free: "Connect", quick: ["Know", "Talk"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+1 Any Stat", "+1 Any Stat", "Connect", "Any Skill"],
    learning: ["Any Skill", "Any Skill", "Connect", "Know", "Perform", "Pilot", "Talk", "Trade"],
  },
  {
    name: "Entertainer", page: 11,
    summary: "A working artist such as a singer, actor, dancer or writer who went looking for an audience.",
    free: "Perform", quick: ["Talk", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Physical", "Connect", "Any Skill"],
    learning: ["Any Combat", "Connect", "Exert", "Notice", "Perform", "Perform", "Sneak", "Talk"],
  },
  {
    name: "Merchant", page: 12,
    summary: "Bought and sold for a living, as a small shopkeeper or as a trader between the stars.",
    free: "Trade", quick: ["Talk", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Any Combat", "Connect", "Fix", "Know", "Notice", "Trade", "Talk"],
  },
  {
    name: "Noble", page: 12,
    summary: "Born or raised into a ruling class and since pushed out of a comfortable seat at court.",
    free: "Lead", quick: ["Connect", "Administer"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Any Combat", "Connect", "Know", "Lead", "Notice", "Pilot", "Talk"],
  },
  {
    name: "Official", page: 12,
    summary: "A government employee such as a clerk, inspector, tax collector or police officer.",
    free: "Administer", quick: ["Talk", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Any Skill", "Connect", "Know", "Lead", "Notice", "Talk", "Trade"],
  },
  {
    name: "Peasant", page: 12,
    summary: "Worked the land by hand on a world that still needs such labour, and got away from it.",
    free: "Exert", quick: ["Sneak", "Survive"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Physical", "Exert", "Any Skill"],
    learning: ["Connect", "Exert", "Fix", "Notice", "Sneak", "Survive", "Trade", "Work"],
  },
  {
    name: "Physician", page: 13,
    summary: "Trained to treat body or mind, as a hospital doctor, ship's surgeon, field medic or back-alley sawbones.",
    free: "Heal", quick: ["Know", "Notice"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Connect", "Fix", "Heal", "Know", "Notice", "Talk", "Trade"],
  },
  {
    name: "Pilot", page: 13,
    summary: "Made a career of operating transport: starships, shuttles, trucks, boats or riding animals.",
    free: "Pilot", quick: ["Fix", "Shoot or Trade"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Connect", "Exert", "Fix", "Notice", "Pilot", "Pilot", "Shoot", "Trade"],
  },
  {
    name: "Politician", page: 14,
    summary: "Sought office or influence at home by whatever means the local culture uses, until it went wrong.",
    free: "Talk", quick: ["Lead", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Connect", "Connect", "Lead", "Notice", "Perform", "Talk", "Talk"],
  },
  {
    name: "Scholar", page: 14,
    summary: "A scientist, professor or keeper of lore whose life has been spent in study.",
    free: "Know", quick: ["Connect", "Administer"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Connect", "Fix", "Know", "Notice", "Perform", "Program", "Talk"],
  },
  {
    name: "Soldier", page: 14,
    summary: "A professional fighter, from a warlord's retainer to a conscript or a corporate trooper.",
    free: "Any Combat", quick: ["Exert", "Survive"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Physical", "Exert", "Any Skill"],
    learning: ["Administer", "Any Combat", "Exert", "Fix", "Lead", "Notice", "Sneak", "Survive"],
  },
  {
    name: "Spacer", page: 14,
    summary: "Works or was born in orbit and deep space, keeping habitats and ships running.",
    free: "Fix", quick: ["Pilot", "Program"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Exert", "Any Skill"],
    learning: ["Administer", "Connect", "Exert", "Fix", "Know", "Pilot", "Program", "Talk"],
  },
  {
    name: "Technician", page: 15,
    summary: "Builds and repairs things for a living, from a village smith to a starship engineer.",
    free: "Fix", quick: ["Exert", "Notice"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Mental", "+2 Mental", "Connect", "Any Skill"],
    learning: ["Administer", "Connect", "Exert", "Fix", "Fix", "Know", "Notice", "Pilot"],
  },
  {
    name: "Thug", page: 15,
    summary: "Hired or volunteered muscle for a gang, a boss, a militia or a neighbourhood.",
    free: "Any Combat", quick: ["Talk", "Connect"],
    growth: ["+1 Any Stat", "+2 Mental", "+2 Physical", "+2 Physical", "Connect", "Any Skill"],
    learning: ["Any Combat", "Connect", "Exert", "Notice", "Sneak", "Stab or Shoot", "Survive", "Talk"],
  },
  {
    name: "Vagabond", page: 15,
    summary: "A rootless wanderer with no money and no home, living off whatever the road offers.",
    free: "Survive", quick: ["Sneak", "Notice"],
    growth: ["+1 Any Stat", "+2 Physical", "+2 Physical", "+2 Mental", "Exert", "Any Skill"],
    learning: ["Any Combat", "Connect", "Notice", "Perform", "Pilot", "Sneak", "Survive", "Work"],
  },
  {
    name: "Worker", page: 15,
    summary: "One of the countless ordinary employees of an industrial world: cook, miner, clerk, servant, lawyer.",
    free: "Work", quick: ["Connect", "Exert"],
    growth: ["+1 Any Stat", "+1 Any Stat", "+1 Any Stat", "+1 Any Stat", "Exert", "Any Skill"],
    learning: ["Administer", "Any Skill", "Connect", "Exert", "Fix", "Pilot", "Program", "Work"],
  },
];

// Fix, Pilot and Program are in the pack only under names shared with other
// games ("Fix (SWN/AWN/CWN) / Craft (WWN)"), which no table entry matches.
const SKILLS = [
  { name: "Fix", summary: "Building, repairing and identifying technology of every kind." },
  { name: "Pilot", summary: "Flying and navigating starships, aircraft and other vehicles, and riding animals." },
  { name: "Program", summary: "Operating, programming and breaking into computers and communications systems." },
];

// [item in the pack, quantity, name for the copy, location]. A generic weapon
// is renamed to what the book calls it.
const PACKAGES = [
  {
    name: "Barbarian", page: 25, credits: 500,
    items: [
      ["Medium primitive weapon", 1, "Spear"],
      ["Leather jacks, thick hides, quilted armor", 1, "Primitive hide armor"],
      ["Shield"],
      ["Small primitive weapon", 1, "Knife"],
      ["Backpack (TL 0)"],
      ["Rations, 1 day", 7],
      ["Rope, 20 meters (TL 0)"],
    ],
  },
  {
    name: "Blade", page: 25, credits: 50,
    items: [
      ["Medium advanced weapon", 1, "Monoblade sword"],
      ["Woven Body Armor"],
      ["Secure Clothing", 1, null, "stowed"],
      ["Small advanced weapon", 1, "Thermal knife"],
      ["Backpack (TL 0)"],
      ["Compad"],
      ["Lazarus patch"],
    ],
  },
  {
    name: "Thief", page: 25, credits: 25,
    items: [
      ["Laser Pistol"],
      ["Armored Undersuit"],
      ["Small advanced weapon", 1, "Monoblade knife"],
      ["Climbing harness"],
      ["Low-light goggles"],
      ["Power cell, type A", 2],
      ["Backpack (TL 0)"],
      ["Compad"],
      ["Metatool"],
    ],
  },
  {
    name: "Hacker", page: 25, credits: 100,
    items: [
      ["Laser Pistol"],
      ["Secure Clothing"],
      ["Toolkit/Postech"],
      ["Spare parts", 3],
      ["Power cell, type A", 2],
      ["Dataslab"],
      ["Metatool"],
      ["Line shunt", 2],
    ],
  },
  {
    name: "Gunslinger", page: 25, credits: 100,
    items: [
      ["Laser Pistol"],
      ["Armored Undersuit"],
      ["Small advanced weapon", 1, "Monoblade Knife"],
      ["Power cell, type A", 8],
      ["Backpack (TL 0)"],
      ["Compad"],
    ],
  },
  {
    name: "Soldier", page: 25, credits: 100,
    items: [
      ["Combat Rifle"],
      ["Woven Body Armor"],
      ["Small primitive weapon", 1, "Knife"],
      ["Ammo, 20 rounds", 4],
      ["Backpack (TL 0)"],
      ["Compad"],
    ],
  },
  {
    name: "Scout", page: 25, credits: 25,
    items: [
      ["Laser Rifle"],
      ["Armored Vacc Suit"],
      ["Small primitive weapon", 1, "Knife"],
      ["Survey scanner"],
      ["Survival kit"],
      ["Binoculars (TL 3)"],
      ["Power cell, type A", 8],
      ["Backpack (TL 0)"],
      ["Compad"],
    ],
  },
  {
    name: "Medic", page: 25, credits: 25,
    items: [
      ["Laser Pistol"],
      ["Secure Clothing"],
      ["Lazarus patch", 4],
      ["Lift", 2],
      ["Backpack (TL 0)"],
      ["Medkit"],
      ["Compad"],
      ["Bioscanner"],
    ],
  },
  {
    name: "Civilian", page: 25, credits: 700,
    items: [
      ["Secure Clothing"],
      ["Compad"],
    ],
  },
  {
    name: "Technician", page: 25, credits: 200,
    items: [
      ["Laser Pistol"],
      ["Armored Undersuit"],
      ["Small advanced weapon", 1, "Monoblade knife"],
      ["Toolkit/Postech"],
      ["Spare parts", 6],
      ["Power cell, type A", 4],
      ["Backpack (TL 0)"],
      ["Dataslab"],
      ["Metatool"],
    ],
  },
];

// The name generators of p. 239-243: twenty-five male names, female names and
// surnames for each of ten languages, in the book's order (each is 4 in 100).
const NAMES = [
  {
    culture: "Arabic",
    male: ["Aamir", "Ayub", "Binyamin", "Efraim", "Ibrahim", "Ilyas", "Ismail", "Jibril", "Jumanah", "Kazi", "Lut", "Matta", "Mohammed", "Mubarak", "Mustafa", "Nazir", "Rahim", "Reza", "Sharif", "Taimur", "Usman", "Yakub", "Yusuf", "Zakariya", "Zubair"],
    female: ["Aisha", "Alimah", "Badia", "Bisharah", "Chanda", "Daliya", "Fatimah", "Ghania", "Halah", "Kaylah", "Khayrah", "Layla", "Mina", "Munisa", "Mysha", "Naimah", "Nissa", "Nura", "Parveen", "Rana", "Shalha", "Suhira", "Tahirah", "Yasmin", "Zulehka"],
    surnames: ["Abdel", "Awad", "Dahhak", "Essa", "Hanna", "Harbi", "Hassan", "Isa", "Kasim", "Katib", "Khalil", "Malik", "Mansoor", "Mazin", "Musa", "Najeeb", "Namari", "Naser", "Rahman", "Rasheed", "Saleh", "Salim", "Shadi", "Sulaiman", "Tabari"],
  },
  {
    culture: "Chinese",
    male: ["Aiguo", "Bohai", "Chao", "Dai", "Dawei", "Duyi", "Fa", "Fu", "Gui", "Hong", "Jianyu", "Kang", "Li", "Niu", "Peng", "Quan", "Ru", "Shen", "Shi", "Song", "Tao", "Xue", "Yi", "Yuan", "Zian"],
    female: ["Biyu", "Changying", "Daiyu", "Huidai", "Huiliang", "Jia", "Jingfei", "Lan", "Liling", "Liu", "Meili", "Niu", "Peizhi", "Qiao", "Qing", "Ruolan", "Shu", "Suyin", "Ting", "Xia", "Xiaowen", "Xiulan", "Ya", "Ying", "Zhilan"],
    surnames: ["Bai", "Cao", "Chen", "Cui", "Ding", "Du", "Fang", "Fu", "Guo", "Han", "Hao", "Huang", "Lei", "Li", "Liang", "Liu", "Long", "Song", "Tan", "Tang", "Wang", "Wu", "Xing", "Yang", "Zhang"],
  },
  {
    culture: "English",
    male: ["Adam", "Albert", "Alfred", "Allan", "Archibald", "Arthur", "Basil", "Charles", "Colin", "Donald", "Douglas", "Edgar", "Edmund", "Edward", "George", "Harold", "Henry", "Ian", "James", "John", "Lewis", "Oliver", "Philip", "Richard", "William"],
    female: ["Abigail", "Anne", "Beatrice", "Blanche", "Catherine", "Charlotte", "Claire", "Eleanor", "Elizabeth", "Emily", "Emma", "Georgia", "Harriet", "Joan", "Judy", "Julia", "Lucy", "Lydia", "Margaret", "Mary", "Molly", "Nora", "Rosie", "Sarah", "Victoria"],
    surnames: ["Barker", "Brown", "Butler", "Carter", "Chapman", "Collins", "Cook", "Davies", "Gray", "Green", "Harris", "Jackson", "Jones", "Lloyd", "Miller", "Roberts", "Smith", "Taylor", "Thomas", "Turner", "Watson", "White", "Williams", "Wood", "Young"],
  },
  {
    culture: "Greek",
    male: ["Alexander", "Alexius", "Anastasius", "Christodoulos", "Christos", "Damian", "Dimitris", "Dysmas", "Elias", "Giorgos", "Ioannis", "Konstantinos", "Lambros", "Leonidas", "Marcos", "Miltiades", "Nestor", "Nikos", "Orestes", "Petros", "Simon", "Stavros", "Theodore", "Vassilios", "Yannis"],
    female: ["Alexandra", "Amalia", "Callisto", "Charis", "Chloe", "Dorothea", "Elena", "Eudoxia", "Giada", "Helena", "Ioanna", "Lydia", "Melania", "Melissa", "Nika", "Nikolina", "Olympias", "Philippa", "Phoebe", "Sophia", "Theodora", "Valentina", "Valeria", "Yianna", "Zoe"],
    surnames: ["Andreas", "Argyros", "Dimitriou", "Floros", "Gavras", "Ioannidis", "Katsaros", "Kyrkos", "Leventis", "Makris", "Metaxas", "Nikolaidis", "Pallis", "Pappas", "Petrou", "Raptis", "Simonides", "Spiros", "Stavros", "Stephanidis", "Stratigos", "Terzis", "Theodorou", "Vasiliadis", "Yannakakis"],
  },
  {
    culture: "Indian",
    male: ["Amrit", "Ashok", "Chand", "Dinesh", "Gobind", "Harinder", "Jagdish", "Johar", "Kurien", "Lakshman", "Madhav", "Mahinder", "Mohal", "Narinder", "Nikhil", "Omrao", "Prasad", "Pratap", "Ranjit", "Sanjay", "Shankar", "Thakur", "Vijay", "Vipul", "Yash"],
    female: ["Amala", "Asha", "Chandra", "Devika", "Esha", "Gita", "Indira", "Indrani", "Jaya", "Jayanti", "Kiri", "Lalita", "Malati", "Mira", "Mohana", "Neela", "Nita", "Rajani", "Sarala", "Sarika", "Sheela", "Sunita", "Trishna", "Usha", "Vasanta"],
    surnames: ["Achari", "Banerjee", "Bhatnagar", "Bose", "Chauhan", "Chopra", "Das", "Dutta", "Gupta", "Johar", "Kapoor", "Mahajan", "Malhotra", "Mehra", "Nehru", "Patil", "Rao", "Saxena", "Shah", "Sharma", "Singh", "Trivedi", "Venkatesan", "Verma", "Yadav"],
  },
  {
    culture: "Japanese",
    male: ["Akira", "Daisuke", "Fukashi", "Goro", "Hiro", "Hiroya", "Hotaka", "Katsu", "Katsuto", "Keishuu", "Kyuuto", "Mikiya", "Mitsunobu", "Mitsuru", "Naruhiko", "Nobu", "Shigeo", "Shigeto", "Shou", "Shuji", "Takaharu", "Teruaki", "Tetsushi", "Tsukasa", "Yasuharu"],
    female: ["Aemi", "Airi", "Ako", "Ayu", "Chikaze", "Eriko", "Hina", "Kaori", "Keiko", "Kyouka", "Mayumi", "Miho", "Namiko", "Natsu", "Nobuko", "Rei", "Ririsa", "Sakimi", "Shihoko", "Shika", "Tsukiko", "Tsuzune", "Yoriko", "Yorimi", "Yoshiko"],
    surnames: ["Abe", "Arakaki", "Endo", "Fujiwara", "Goto", "Ito", "Kikuchi", "Kinjo", "Kobayashi", "Koga", "Komatsu", "Maeda", "Nakamura", "Narita", "Ochi", "Oshiro", "Saito", "Sakamoto", "Sato", "Suzuki", "Takahashi", "Tanaka", "Watanabe", "Yamamoto", "Yamasaki"],
  },
  {
    culture: "Latin",
    male: ["Agrippa", "Appius", "Aulus", "Caeso", "Decimus", "Faustus", "Gaius", "Gnaeus", "Hostus", "Lucius", "Mamercus", "Manius", "Marcus", "Mettius", "Nonus", "Numerius", "Opiter", "Paulus", "Proculus", "Publius", "Quintus", "Servius", "Tiberius", "Titus", "Volescus"],
    female: ["Appia", "Aula", "Caesula", "Decima", "Fausta", "Gaia", "Gnaea", "Hosta", "Lucia", "Maio", "Marcia", "Maxima", "Mettia", "Nona", "Numeria", "Octavia", "Postuma", "Prima", "Procula", "Septima", "Servia", "Tertia", "Tiberia", "Titia", "Vibia"],
    surnames: ["Antius", "Aurius", "Barbatius", "Calidius", "Cornelius", "Decius", "Fabius", "Flavius", "Galerius", "Horatius", "Julius", "Juventius", "Licinius", "Marius", "Minicius", "Nerius", "Octavius", "Pompeius", "Quinctius", "Rutilius", "Sextius", "Titius", "Ulpius", "Valerius", "Vitellius"],
  },
  {
    culture: "Nigerian",
    male: ["Adesegun", "Akintola", "Amabere", "Arikawe", "Asagwara", "Chidubem", "Chinedu", "Chiwetei", "Damilola", "Esangbedo", "Ezenwoye", "Folarin", "Genechi", "Idowu", "Kelechi", "Ketanndu", "Melubari", "Nkanta", "Obafemi", "Olatunde", "Olumide", "Tombari", "Udofia", "Uyoata", "Uzochi"],
    female: ["Abike", "Adesuwa", "Adunola", "Anguli", "Arewa", "Asari", "Bisola", "Chioma", "Eduwa", "Emilohi", "Fehintola", "Folasade", "Mahparah", "Minika", "Nkolika", "Nkoyo", "Nuanae", "Obioma", "Olafemi", "Shanumi", "Sominabo", "Suliat", "Tariere", "Temedire", "Yemisi"],
    surnames: ["Adegboye", "Adeniyi", "Adeyeku", "Adunola", "Agbaje", "Akpan", "Akpehi", "Aliki", "Asuni", "Babangida", "Ekim", "Ezeiruaku", "Fabiola", "Fasola", "Nwokolo", "Nzeocha", "Ojo", "Okonkwo", "Okoye", "Olaniyan", "Olawale", "Olumese", "Onajobi", "Soyinka", "Yamusa"],
  },
  {
    culture: "Russian",
    male: ["Aleksandr", "Andrei", "Arkady", "Boris", "Dmitri", "Dominik", "Grigory", "Igor", "Ilya", "Ivan", "Kiril", "Konstantin", "Leonid", "Nikolai", "Oleg", "Pavel", "Petr", "Sergei", "Stepan", "Valentin", "Vasily", "Viktor", "Yakov", "Yegor", "Yuri"],
    female: ["Aleksandra", "Anastasia", "Anja", "Catarina", "Devora", "Dima", "Ekaterina", "Eva", "Irina", "Karolina", "Katlina", "Kira", "Ludmilla", "Mara", "Nadezdha", "Nastassia", "Natalya", "Oksana", "Olena", "Olga", "Sofia", "Svetlana", "Tatyana", "Vilma", "Yelena"],
    surnames: ["Abelev", "Bobrikov", "Chemerkin", "Gogunov", "Gurov", "Iltchenko", "Kavelin", "Komarov", "Korovin", "Kurnikov", "Lebedev", "Litvak", "Mekhdiev", "Muraviov", "Nikitin", "Ortov", "Peshkov", "Romasko", "Shvedov", "Sikorski", "Stolypin", "Turov", "Volokh", "Zaitsev", "Zhukov"],
  },
  {
    culture: "Spanish",
    male: ["Alejandro", "Alonso", "Amelio", "Armando", "Bernardo", "Carlos", "Cesar", "Diego", "Emilio", "Estevan", "Felipe", "Francisco", "Guillermo", "Javier", "Jose", "Juan", "Julio", "Luis", "Pedro", "Raul", "Ricardo", "Salvador", "Santiago", "Valeriano", "Vicente"],
    female: ["Adalina", "Aleta", "Ana", "Ascencion", "Beatriz", "Carmela", "Celia", "Dolores", "Elena", "Emelina", "Felipa", "Inez", "Isabel", "Jacinta", "Lucia", "Lupe", "Maria", "Marta", "Nina", "Paloma", "Rafaela", "Soledad", "Teresa", "Valencia", "Zenaida"],
    surnames: ["Arellano", "Arispana", "Borrego", "Carderas", "Carranzo", "Cordova", "Enciso", "Espejo", "Gavilan", "Guerra", "Guillen", "Huertas", "Illan", "Jurado", "Moretta", "Motolinia", "Pancorbo", "Paredes", "Quesada", "Roma", "Rubiera", "Santoro", "Torrillas", "Vera", "Vivero"],
  },
];

const COMBAT = "a combat Focus";
const NONCOMBAT = "a non-combat Focus";
const CORE = "Each psychic skill comes with its discipline's core technique.";

const FLAGS = {
  "Class: Warrior": { foci: [COMBAT] },
  "Class: Expert": { foci: [NONCOMBAT] },
  "Class: Psychic": {
    skills: ["Any Psychic", "Any Psychic"],
    powers: [`${CORE} A skill taken twice is level-1 and adds one level-1 technique of that discipline.`],
  },
  "Class: Adventurer (Partial Warrior)": { partial: true, foci: [COMBAT] },
  "Class: Adventurer (Partial Expert)": { partial: true, foci: [NONCOMBAT] },
  "Class: Adventurer (Partial Psychic)": { partial: true, skills: ["Any Psychic"], powers: [CORE] },
  // Foci whose bonus skill the description does not name in the usual words.
  "Psychic Training": { skills: ["Any Psychic"] },
  Specialist: { skills: ["Any Non-Combat"] },
  "Wild Psychic Talent": { powers: ["One discipline's core technique, or one level-1 technique that does not build on it."] },
};

const FOLDER_FLAGS = {
  // Skills named for several games at once; the builder uses the plain ones.
  "Trained List": { exclude: true },
  // Effort pools filed as features, not Foci to pick.
  Features: { exclude: true },
};

export default {
  game: "swn",
  book: "Stars Without Number Revised",
  items: "swn-items",
  tables: "swn-roll-tables",
  skillFolder: "General Skills",
  skillSource: "Revised",
  backgrounds: BACKGROUNDS,
  skills: SKILLS,
  packages: PACKAGES,
  names: NAMES,
  flags: FLAGS,
  folderFlags: FOLDER_FLAGS,
};
