(v/bin/python people.py nam > out/nam.log 2>&1 & v/bin/python people.py nu > out/nu.log 2>&1; wait); tail -${1:-40} out/nam.log; tail -${1:-42} out/nu.log
