// Inicijali za krug sa profilom u zaglavlju: prvo slovo imena i prezimena ("Ognjen Stepanović" -> "OS").
// Kad nema prezimena, samo prvo slovo imena; kad nema ničega, upitnik.
export function initials(firstName: string, lastName: string): string {
  const letters = [firstName, lastName].map((name) => Array.from(name.trim())[0] ?? "").join("");
  return letters ? letters.toLocaleUpperCase() : "?";
}
