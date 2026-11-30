.PHONY: test up smoke
test:
	python3 -m unittest discover -s tests -v
	node --test tests/*.test.mjs
up:
	docker compose up --build -d --wait
smoke:
	python3 scripts/smoke.py
