# Cyber Path

An interactive cybersecurity course in the browser: 18 units, from the CIA triad to cloud, forensics and blockchain.

- **Path**: short lessons with three levels each (Learn, Practice, Mastery), a case file and a checkpoint per unit
- **Exercises**: matching, multiple choice, typing, commands, ordering, sorting and incident scenarios
- **Review**: spaced repetition of terms and commands, flashcards, glossary
- **Labs**: subnetting, ports, binary and hex, chmod, firewall rules, ciphers, hashing and mining, RSA and Diffie-Hellman, phishing, interview questions
- Installable, works offline, keeps progress in your browser only (no account, no tracking)

## Run it

```sh
npm install
npm run dev
```

`npm run build` type-checks and writes a static site to `dist/`.

## Add content

Units live in `src/data/units1.ts` to `units3.ts` and use the small helpers in `src/data/dsl.ts`. Exercises are generated from that data. Duplicate terms or questions stop the app with an error.

All people, companies and incidents in the case files are fictional. The cryptography labs are for learning only. Practise offensive techniques only on systems you own or have written permission to test.
