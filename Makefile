# Ubuntu 26.04 só tem webkit2gtk-4.1: o Wails precisa da tag para não procurar a 4.0.
TAGS := webkit2_41

build:
	wails build -tags $(TAGS)

dev:
	wails dev -tags $(TAGS)

doctor:
	wails doctor

front:
	cd frontend && npm run build

.PHONY: build dev doctor front
