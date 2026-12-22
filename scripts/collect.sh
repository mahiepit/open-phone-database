#!/bin/sh
# Read-only dump of what a connected Android phone reports about itself.
#
#   sh scripts/collect.sh > phone.txt
#   phonedb check phone.txt
#
# The dump contains the serial number (ro.serialno). Remove it before sharing the file:
#   grep -v serial phone.txt > shareable.txt
adb "$@" shell 'getprop; cat /proc/cpuinfo; head -n 1 /proc/meminfo; wm size; wm density; dumpsys SurfaceFlinger | grep GLES'
