BEGIN {
 FS=OFS="\t"
 split("browser stream gaming shop social ai cloud other", a, " ")
 for (i in a) allowed[a[i]]=1
}
{
 if ($1 !~ /^[a-z0-9_]+$/ || !$2 || !$3 || !$4 || seen[$1]++ || names[tolower($3)]++) exit 1
 if (!($2 in allowed)) $2="other"
 if (FILENAME==ARGV[2]) {
   if (NF!=4 || $4 !~ /^[a-z0-9.-]+( [a-z0-9.-]+)*$/) exit 1
   $5=0
 }
 cats[$2]=1
 print
}
END {
 for (c in allowed) if (seen[c] || !(c in cats)) exit 1
}
