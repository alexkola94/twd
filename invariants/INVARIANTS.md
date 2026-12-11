# Invariants: TWD

Εγκρίθηκαν από τον Alex στις 2026-12-11, όταν το TWD έγινε δημόσιο χωρίς login (το R12 του operator repository κρατά πλέον μόνο το Μέτρον).
Ισχύουν μόνο όταν τους καλύπτει το `invariants.lock`.

## I1: Ο server δεν κρατά τίποτα

- **Κανόνας:** Ο server σερβίρει μόνο αρχεία του `site/` με GET και HEAD. Δεν δίνει cookie και απαντά 405 σε κάθε άλλη μέθοδο.
- **Κανόνας:** Το `server.js` δεν γράφει αρχεία και δεν στέλνει δεδομένα πουθενά.
- **Test:** `invariants/tests/invariants.test.mjs`, τα tests `I1`

## I2: Η πρόοδος μένει στο browser

- **Κανόνας:** Η σελίδα στέλνει μόνο ένα request για το `/version.json` και φορτώνει μόνο το `/m.js`. Δεν κάνει POST, beacon ή socket με δεδομένα προόδου.
- **Γιατί:** το site είναι δημόσιο, άρα η πρόοδος κάθε επισκέπτη μένει μόνο στη συσκευή του.
- **Test:** `invariants/tests/invariants.test.mjs`, το test `I2`
