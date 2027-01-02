# Orrery

Orrery exists to make showing up visible, so that even the smallest effort on the worst day leaves something behind that lasts.

## How it works

Orrery is a virtual model of a solar system in which every body is a day of your life. Planets, asteroids and tiny specks circle on their orbits, and each one stands for a day you showed up.

The system starts out empty. Every day you show up, you add one rock, and it stays in orbit for good. After a thousand rocks the system is complete, and a new one begins around a different sun. Showing up means doing at least one thing right, even if it's one page read or one push-up.

You draw the rock's shape, choose its size by how the day went, and can leave a note. A great day might become a large rock, a barely rescued one a tiny rock. When you're out of energy, you can add a small random one without deciding anything.

It's the last step of an evening reflection. Zoom out to see everything you've built up, or tap any rock for a glimpse of a random day from your past.

## Vision

Consistency is hard to see. Good days leave no trace, and one bad day can feel as if it cancelled them all. Orrery, inspired by *Atomic Habits*, turns each day into a drop in the ocean and lets you look at the ocean.

That is why the sky only ever grows. There is no streak, because a streak falls to zero on the day you most need a reason to return. There are no checklists or scores either. Orrery only asks whether you showed up, and remembers that you did.

## Status

In development. Orrery will be an installable web app for one person, self-hosted on a home NAS. The first release covers the first solar system, login, adding and drawing rocks, revisiting a day, and installing the app. Editing, back-dating, search and backups follow. Work is tracked in GitHub Issues.

## Quick start

Needs Node 24 or newer.

```sh
npm install
npm run dev     # the app at http://localhost:5173, reloading on changes
npm run check   # formatting, linting, types and tests
npm run build && PASSWORD=evening-rock npm start   # the built app at http://localhost:3000
```

In development the password is `evening-rock`, unless `PASSWORD` is set.

## Documentation

- [Principles](docs/principles.md): design rules and scope; read before proposing or designing a feature
- [Product](docs/product.md): exact behaviour of adding, editing, back-dating and revisiting rocks
- [Sky](docs/sky.md): the solar systems, layout, art style and performance, with reference images; read before visual or rendering work
- [Interface](docs/interface.md): controls, gestures, tints and lettering, with reference images; read before designing or building a screen
- [Operations](docs/operations.md): image, first start on the NAS, reverse proxy, updates and data; read before deploying or changing the Compose file
- [Architecture](docs/architecture.md): stack, data, hosting and security; read before building the app or changing stored data
