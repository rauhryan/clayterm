WASM_CC ?= zig cc
WASM_LD ?= wasm-ld
TARGET = clayterm.wasm
SRC = src/module.c
OBJ = build/module.o

CFLAGS = --target=wasm32-freestanding -nostdlib -O2 \
         -DCLAY_IMPLEMENTATION -DCLAY_WASM \
         -Isrc -I.

LDFLAGS = --no-entry \
          --import-memory \
          --stack-first \
          --export-all \
          --allow-undefined

all: $(TARGET)
	@echo "Built $(TARGET) ($$(wc -c < $(TARGET)) bytes)"

DEPS = $(wildcard src/*.c src/*.h)

build:
	mkdir -p build

$(OBJ): $(DEPS) | build
	$(WASM_CC) $(CFLAGS) -c -o $@ $(SRC)

$(TARGET): $(OBJ)
	$(WASM_LD) $(LDFLAGS) -o $@ $(OBJ)

clean:
	rm -rf build $(TARGET)

.PHONY: all clean
