.DEFAULT_GOAL := help
.PHONY: help logs test docker-test stop build up up-view install setup run admin view web-install web

PYTHON ?= .venv/bin/python
PIP ?= $(PYTHON) -m pip
UV ?= $(PYTHON) -m uv

help:
	@perl -nle'print $& if m{^[a-zA-Z_-]+:.*?## .*$$}' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-25s\033[0m %s\n", $$1, $$2}'

install: ## install all Python dependencies (local dev)
	test -x $(PYTHON) || python3.12 -m venv .venv
	$(PIP) install uv
	$(UV) pip install -r requirements/local.txt

setup: install ## install deps + Playwright browsers + migrate + bootstrap CRM
	$(PYTHON) -m playwright install --with-deps chromium
	$(PYTHON) manage.py migrate --no-input
	$(PYTHON) manage.py setup_crm

run: ## run the daemon
	$(PYTHON) manage.py rundaemon

test: ## run the test suite
	$(PYTHON) -m pytest

admin: ## start the Django Admin web server
	@echo ""
	@echo "  Django Admin: http://localhost:8000/admin/"
	@echo "  No superuser yet? Run: $(PYTHON) manage.py createsuperuser"
	@echo ""
	$(PYTHON) manage.py runserver

web-install: ## install the local Next.js operator console dependencies
	cd web && npm install

web: ## start the local Next.js operator console at 127.0.0.1:3000
	cd web && npm run dev

# Docker targets
logs: ## follow the logs of the service
	docker compose -f local.yml logs -f

docker-test: ## run tests in Docker
	docker compose -f local.yml run --remove-orphans app py.test -vv -p no:cacheprovider

stop: ## stop all services defined in Docker Compose
	docker compose -f local.yml stop

build: ## build all services defined in Docker Compose
	docker compose -f local.yml build

up: ## run the defined service in Docker Compose
	docker compose -f local.yml up --build -d
	docker compose -f local.yml logs -f

up-view: ## run the defined service in Docker Compose and open vinagre
	docker compose -f local.yml up --build -d
	sleep 3
	$(MAKE) view
	docker compose -f local.yml logs -f app

view: ## open vinagre to view the app
	@sh -c 'vinagre vnc://127.0.0.1:5900 > /dev/null 2>&1 &'
