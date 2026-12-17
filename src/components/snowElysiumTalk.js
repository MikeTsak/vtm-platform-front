// What the Haven's residents say: a word or two over a head (short enough for a phone).
// Greek rules: names without an article, nothing gendered, never a real player.

const pick = (list, rand = Math.random) => list[Math.floor(rand() * list.length)];

export const BUBBLE = {
  work: {
    hatch: ['Φτυάρι!', 'Χιονίζει στην Αθήνα!', 'Κι άλλο φτυάρι', 'Πέφτει, πέφτει', 'Πάγωσαν τα χέρια μου'],
    power: ['Βολτ!', 'Σπίθες!', 'Πιο δυνατά!', 'Ποιος έσβησε το φως;'],
    water: ['Στάζει πάλι', 'Γλουγλου', 'Άνοιξε τη βάνα'],
    food: ['Μουσακάς!', 'Ποιος θέλει σουβλάκι;', 'Αλάτι, λίγο αλάτι', 'Καίγεται το φαγητό!'],
    fuel: ['Μυρίζει βενζίνη', 'Ασπρόπυργος, βάρδια', 'Γέμισε το βαρέλι'],
    machine: ['Χιόνι, χιόνι!', 'Μπρρρ!', 'Κι άλλος σωρός', 'Η μηχανή τραγουδάει'],
    blood: ['Ένα μπουκαλάκι ακόμα', 'Ζεστό ακόμα', 'Μην το πιεις!'],
    nuclear: ['Μην αγγίζεις το κόκκινο', 'Ζεσταίνεται...', 'Ο Δημόκριτος ξέρει'],
    magic: ['Άμπρα κατάμπρα', 'Ξόρκι για χιόνι', 'Λάμπει!'],
    library: ['Σσσ, διαβάζω', 'Άλλο ένα κεφάλαιο', 'Ενδιαφέρον...'],
    machineshop: ['Κλανγκ!', 'Βίδα, βίδα', 'Το φτιάχνω'],
    armory: ['Γεμάτο το όπλο', 'Καθαρίζω την κάνη'],
    luxury: ['Τι ωραίο σαλόνι', 'Λίγη σαμπάνια;'],
    lab: ['Εύρηκα!', 'Μπλουμπ μπλουμπ', 'Δοκιμαστικός σωλήνας'],
    surgery: ['Νυστέρι!', 'Ακίνητος, παρακαλώ'],
    business: ['Ορίστε η απόδειξη', 'Πελάτες!', 'Καλώς ήρθατε'],
    shrine: ['Ένα κερί ακόμα', 'Προσευχή για χιόνι'],
    cell: ['Αφήστε με έξω!', 'Δεν έκανα τίποτα', 'Κρύο κελί'],
  },
  idle: ['Ζζζ...', 'Καλό κρεβάτι', 'Πότε βάρδια;', 'Ξεκούραση!'],
  liked: ['Εδώ είμαι σπίτι μου', 'Το δωμάτιό μου!', 'Τέλεια δουλειά'],
  party: ['Απεργία!', 'Χορός!', 'Όπα!', 'Κι άλλη μουσική!', 'Ζήτω το σωματείο!'],
  incident: ['Βοήθεια!', 'Φωτιά!', 'Τρέξτε!', 'Ποιος το έσπασε;'],
  kind: {
    greek: ['Μα τον Δία!', 'Ωραίο σπίτι', 'Θέλω μια σπονδή'],
    vampire: ['Τι ώρα είναι;', 'Ποτέ πριν τη δύση', 'Κρύα νύχτα'],
    beast: ['Γρρ...', 'Αουουου!', 'Μυρίζω κάτι'],
    xmas: ['Χο χο χο!', 'Καλά Χριστούγεννα!', 'Μελομακάρονο;'],
    folk: ['Φτου φτου', 'Κάτι ακούστηκε', 'Να χτυπήσω ξύλο'],
  },
  // one per ability: whoever has it says so now and then
  ability: {
    bound: 'Πού είναι η έξοδος;', alone: 'Θέλω ησυχία', golden: 'Μην αγγίζεις!', eats: 'Πεινάω...',
    pigs: 'Ελάτε, γουρουνάκια', mimic: 'Ό,τι κάνεις, κάνω', fated: 'Είναι γραμμένο', stir: 'Πλακωθείτε!',
    hush: 'Σσσ!', thrift: 'Κάθε δεκάρα μετράει', leech: 'Λίγη δουλειά σου;', humble: 'Όχι βιασύνες',
    kin: 'Θέλω τη φάρα μου', wingWork: 'Πάμε, όλοι μαζί!', partyChaos: 'Πότε είναι το πάρτι;',
    wingChaos: 'Το φτιάχνω εγώ', night: 'Ξυπνήστε με στο πάρτι', immune: 'Δεν με πιάνει τίποτα',
    pair: 'Πού είναι το ταίρι;', beds: 'Χρειάζομαι χώρο', only: 'Εδώ και πουθενά αλλού',
    brave: 'Φέρτε μου το πρόβλημα', frugal: 'Μια μπουκιά μου φτάνει', quick: 'Το έμαθα ήδη',
  },
};

// secret lines: who says what when someone they know shares the room (never announced anywhere)
export const SECRET = {
  odysseus: { penelope: 'Γύρισα. Άργησα λίγο.' },
  penelope: { odysseus: 'Είκοσι χρόνια, και πάλι αργείς.' },
  sisyphus: { atlas: 'Εσύ τον ουρανό, εγώ μια πέτρα. Αλλάζουμε;' },
  atlas: { sisyphus: 'Η δική σου τουλάχιστον κατεβαίνει.' },
  hades: { persephone: 'Πάλι ρόδι έφερες;', charon: 'Βάρκα, όχι ασανσέρ. Το είπαμε.' },
  persephone: { hades: 'Έξι μήνες εδώ, έξι στο χιόνι.' },
  charon: { hades: 'Αφεντικό, ο οβολός δεν φτάνει για το ασανσέρ.' },
  orpheus: { persephone: 'Μην κοιτάξω πίσω. Μην κοιτάξω πίσω.' },
  zeus: { hera: 'Αγάπη μου, απλώς βοηθούσα στον κοιτώνα.' },
  hera: { zeus: 'Πού ήσουν χθες βράδυ;' },
  perseus: { medusa: 'Δεν κοιτάω. Δεν κοιτάω.' },
  medusa: { perseus: 'Κοίτα με στα μάτια όταν σου μιλάω.' },
};

// a word or two for c: sit = { room: type | null (resting), liked, party, incident, with: [ids in the same room] }
export function bubbleFor(c, sit, rand = Math.random) {
  if (sit.party) return pick(BUBBLE.party, rand);
  if (sit.incident) return pick(BUBBLE.incident, rand);
  const known = c && SECRET[c.id] ? (sit.with || []).filter((o) => SECRET[c.id][o]) : [];
  if (known.length && rand() < 0.4) return SECRET[c.id][pick(known, rand)];
  const own = c ? Object.keys(BUBBLE.ability).filter((k) => c[k] != null && c[k] !== false) : [];
  if (own.length && rand() < 0.25) return BUBBLE.ability[pick(own, rand)];
  if (c?.kind && BUBBLE.kind[c.kind] && rand() < 0.2) return pick(BUBBLE.kind[c.kind], rand);
  if (!sit.room || sit.room === 'dorm') return pick(BUBBLE.idle, rand);
  if (sit.liked && rand() < 0.4) return pick(BUBBLE.liked, rand);
  return pick(BUBBLE.work[sit.room] || BUBBLE.idle, rand);
}
