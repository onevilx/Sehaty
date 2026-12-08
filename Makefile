.PHONY: all up down re logs ps

all:
	docker compose up -d --build

up:
	docker compose up -d

down:
	docker compose down

re:
	docker compose down
	docker compose up -d --build

logs:
	docker compose logs -f

ps:
	docker compose ps

