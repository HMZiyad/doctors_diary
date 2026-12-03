COMPOSE_DEV = docker compose -f docker-compose.yml -f docker-compose.dev.yml
COMPOSE_PROD = docker compose -f docker-compose.yml -f docker-compose.prod.yml

.PHONY: up down build logs ps restart migrate seed lint type-check test clean prod-up prod-down

up:
	$(COMPOSE_DEV) up --build -d

up-fg:
	$(COMPOSE_DEV) up --build

down:
	$(COMPOSE_DEV) down

build:
	$(COMPOSE_DEV) build

logs:
	$(COMPOSE_DEV) logs -f

ps:
	$(COMPOSE_DEV) ps

restart:
	$(COMPOSE_DEV) restart

migrate:
	$(COMPOSE_DEV) exec -T api pnpm --filter @dental-crm/api db:migrate:dev

seed:
	$(COMPOSE_DEV) exec -T api pnpm --filter @dental-crm/api db:seed

lint:
	$(COMPOSE_DEV) exec -T api pnpm --filter @dental-crm/shared lint
	$(COMPOSE_DEV) exec -T api pnpm --filter @dental-crm/api lint
	$(COMPOSE_DEV) exec -T web pnpm --filter @dental-crm/ui lint
	$(COMPOSE_DEV) exec -T web pnpm --filter @dental-crm/web lint

type-check:
	$(COMPOSE_DEV) exec -T api pnpm --filter @dental-crm/shared type-check
	$(COMPOSE_DEV) exec -T api pnpm --filter @dental-crm/api type-check
	$(COMPOSE_DEV) exec -T web pnpm --filter @dental-crm/ui type-check
	$(COMPOSE_DEV) exec -T web pnpm --filter @dental-crm/web type-check

test:
	$(COMPOSE_DEV) exec -T api pnpm --filter @dental-crm/shared test
	$(COMPOSE_DEV) exec -T api pnpm --filter @dental-crm/api test
	$(COMPOSE_DEV) exec -T web pnpm --filter @dental-crm/ui test
	$(COMPOSE_DEV) exec -T web pnpm --filter @dental-crm/web test

prod-up:
	$(COMPOSE_PROD) up --build -d

prod-down:
	$(COMPOSE_PROD) down

clean:
	$(COMPOSE_DEV) down -v --remove-orphans
