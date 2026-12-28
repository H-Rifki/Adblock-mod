#!/bin/sh
set -eu
tick(){
 result=$(printf '%s\n' 'tiktok:01234:1320:420' 'tiktok:0:1320:420' 'music:6:480:540' | sh src/clock.sh test "$1" "$2" "$3")
 [ "$result" = "$4" ]
}
tick 0 21 59 ''
tick 0 22 00 tiktok
tick 1 00 00 tiktok
tick 5 06 59 tiktok
tick 5 07 00 ''
tick 5 22 00 ''
tick 6 08 09 music
tick 6 09 00 ''
echo 'PASS: schedule boundaries, overlaps and midnight'
