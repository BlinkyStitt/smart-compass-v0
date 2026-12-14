# Serial narrow prototype acceptance. Wide exports remain an archived reference.
# Rebuild the baseline once, then fit and package Rev A before site publication.
# These commands are mandatory: absent implementations/apps are errors.
validate:
    mkdir -p .build
    python3 -m unittest discover -s hardware/enclosure -p 'test_*.py' -v
    python3 designs/stacked/run.py test
    python3 hardware/enclosure/electrical.py check
    python3 -m unittest discover -s designs/carrier -p 'test_*.py' -v
    just cad cad-check print-check demo-check carrier-prints
    python3 -m unittest discover -s site -p 'test_*.py' -v
    python3 site/sample.py
    node site/energy.mjs --check
    python3 site/build.py --output .build/compass-pages
    python3 site/verify.py local --directory .build/compass-pages

# Check the current carrier fit and atomically publish its complete print ZIP.
carrier-prints:
    python3 designs/carrier/rebuild_prints.py
