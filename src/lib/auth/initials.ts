// Initials for the profile circle in the header: first letter of first and last name ("Ognjen Stepanović" -> "OS").
// With no last name, just the first letter of the first name; with nothing, a question mark.
export function initials(firstName: string, lastName: string): string {
  const letters = [firstName, lastName].map((name) => Array.from(name.trim())[0] ?? "").join("");
  return letters ? letters.toLocaleUpperCase() : "?";
}
