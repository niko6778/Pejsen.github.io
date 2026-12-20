#!/usr/bin/perl
# Henter "Biome & Creature Gear" fra wowforeverbislist.com og skriver loot/biome-data.js:
# items der får bonus mod en creature type eller i et biome, og hvilke specs' BiS de slår mod hver raid-boss.
# Kør fra repoets rod i Git Bash:  perl tools/update-biome.pl
use strict; use warnings; use utf8; use JSON::PP; use Encode 'decode';
binmode STDOUT, ':utf8';
my $base = 'https://wowforeverbislist.com';
sub get { my $u = shift; my $s = `curl -sfL --compressed --retry 2 -m 60 -A "Mozilla/5.0 (Topform loot page)" "$u"`; die "Kunne ikke hente $u\n" if $? || !$s; return decode('UTF-8', $s); }
sub txt { my $s = shift // ''; $s =~ s/<[^>]*>//g; $s =~ s/&#x([0-9a-f]+);/chr hex $1/gie; $s =~ s/&#(\d+);/chr $1/ge; $s =~ s/&amp;/&/g; $s =~ s/&lt;/</g; $s =~ s/&gt;/>/g; $s =~ s/&quot;/"/g; $s =~ s/\s+/ /g; $s =~ s/^ | $//g; return $s; }
my $page = get("$base/biome-creature-gear/");
my $loot = decode_json(Encode::encode('UTF-8', get("$base/data/loot/index.json")));
my %from = map { $_->{id} => join(' – ', grep { $_ } $_->{z}, $_->{b}) } @$loot;

# Bosser: creature type og biome
my %boss;
while ($page =~ m{<li role="option"[^>]*data-v="([^"]+)" data-t="([^"]*)" data-bs="([^"]*)".*?<small>(.*?)</small>}g) {
  my ($v, $t, $b, $what) = (txt($1), $2, $3, txt($4)); my ($raid, $name) = split m{/}, $v, 2;
  $boss{$name} = { raid => $raid, what => $what, t => [split ' ', $t], b => [split ' ', $b] };
}
die "Fandt ingen bosser – siden ser anderledes ud\n" if keys %boss < 20;

# Items
my (@items, %specs, @specs);
for my $row ($page =~ /(<tr data-t=.*?<\/tr>)/sg) {
  my ($t, $b) = $row =~ /^<tr data-t="([^"]*)" data-b="([^"]*)"/ or next;
  my ($id, $q) = $row =~ /data-loot="(\d+)" data-q="(\d)"/ or next;
  my ($icon) = $row =~ m{icons/medium/([^".]+)\.jpg};
  my ($name) = $row =~ m{<a class="q\d"[^>]*>(.*?)</a>}s;
  my ($meta) = $row =~ m{<span class="bg-meta">(.*?)</span>}s; $meta = txt($meta); $meta =~ s/ · in our BiS lists$//; $meta =~ s/ · $//;
  my ($eff) = $row =~ m{<td class="bg-eff"><div>(.*?)</div>}s;
  my %beats;
  while ($row =~ m{<div class="bg-beats" data-ph="(\w+)"[^>]*>(.*?)</div>}sg) {
    my ($ph, $h) = ($1, $2);
    while ($h =~ m{<a class="bg-beat cls-(\w+)"[^>]*>(.*?) <b>\+(\d+)%</b></a>}g) {
      my ($cls, $label, $pct) = ($1, txt($2), $3 + 0);
      if (!exists $specs{$label}) { $specs{$label} = @specs; push @specs, [$label, ucfirst $cls]; }
      push @{ $beats{$ph} }, [$specs{$label}, $pct];
    }
  }
  next if !%beats;
  push @items, [$id + 0, txt($name), $q + 0, $icon // '', $meta, [split ' ', $t], [split ' ', $b], txt($eff), $from{$id} // '', { map { $_ => $beats{$_} } sort keys %beats }];
}
die "Fandt for få items – siden ser anderledes ud\n" if @items < 50;
@items = sort { $a->[0] <=> $b->[0] } @items;

my $J = JSON::PP->new->canonical;
my $out = "// Items med bonus mod en creature type eller i et biome, fra wowforeverbislist.com/biome-creature-gear. Lavet af tools/update-biome.pl – ret ikke i hånden.\n"
  . "// Boss → creature types (t) og biomes (b)\nconst BIOME_BOSSES = " . $J->encode(\%boss) . ";\n"
  . "// [spec som på siden, klasse]\nconst BIOME_SPECS = " . $J->encode(\@specs) . ";\n"
  . "// [id, navn, kvalitet, ikon, slot og ilvl, types, biomes, effekt, hvor det dropper, { preraid | raidp1: [[spec, % bedre end BiS], …] }]\nconst BIOME_ITEMS = [\n"
  . join('', map { $J->encode($_) . ",\n" } @items) . "];\n";
my $h; my $old = open($h, '<:utf8', 'loot/biome-data.js') ? do { local $/; <$h> } : ''; $old =~ s/\r//g;
print scalar(@items), " items og ", scalar(keys %boss), " bosser fra wowforeverbislist.com\n";
if ($old eq $out) { print "Ingen ændringer på wowforeverbislist.com\n"; exit; }
open $h, '>:utf8', 'loot/biome-data.js' or die $!; print $h $out; close $h;
my $html = do { open my $x, '<:utf8', 'loot/index.html' or die; local $/; <$x> }; $html =~ s/\r//g;
$html =~ s/(biome-data\.js\?v=)(\d+)/$1 . ($2 + 1)/e; open my $x, '>:utf8', 'loot/index.html' or die; print $x $html; close $x;
print "Ændret: boss-gear\n";
