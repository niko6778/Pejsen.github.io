#!/usr/bin/perl
# Henter BiS-listerne fra wowtbc.gg og skriver loot/bis-data.js (T1, kun raid-items) og
# loot/gear-data.js (alle items og hvor de kommer fra, til siden "BiS farm").
# Kør fra repoets rod i Git Bash:  perl tools/update-bis.pl
use strict; use warnings; use utf8; use JSON::PP; use File::Temp 'tempdir';
binmode STDOUT, ':utf8';
my $base = 'https://wowtbc.gg/page-data/warcraftforever/';
my $dir = tempdir(CLEANUP => 1);
# wowtbc-side → [klasse, spec som på rosteret]. Tom spec = findes ikke på rosteret, vises kun på itemet.
my @specs = (
  ['balance-druid','Druid','Balance'], ['feral-dps-druid','Druid','Feral'], ['feral-tank-druid','Druid','Guardian'], ['restoration-druid','Druid','Restoration'],
  ['beast-mastery-hunter','Hunter','Beastmastery'], ['marksmanship-hunter','Hunter','Marksmanship'], ['survival-hunter','Hunter','Survival'], ['survival-melee-hunter','Hunter','Melee Survival'],
  ['arcane-mage','Mage','Arcane'], ['fire-mage','Mage','Fire'], ['frost-mage','Mage','Frost'],
  ['holy-paladin','Paladin','Holy'], ['protection-paladin','Paladin','Protection'], ['retribution-paladin','Paladin','Retribution'], ['shockadin-paladin','Paladin','Shockadin'],
  ['discipline-priest','Priest','Discipline'], ['holy-priest','Priest','Holy'], ['shadow-priest','Priest','Shadow'],
  ['assassination-rogue','Rogue','Assassination'], ['combat-rogue','Rogue','Combat'], ['subtlety-rogue','Rogue','Subtlety'],
  ['elemental-shaman','Shaman','Elemental'], ['enhancement-shaman','Shaman','Enhancement'], ['restoration-shaman','Shaman','Restoration'],
  ['affliction-warlock','Warlock','Affliction'], ['demonology-warlock','Warlock','Demonology'], ['destruction-warlock','Warlock','Destruction'],
  ['arms-warrior','Warrior','Arms'], ['fury-warrior','Warrior','Fury'], ['protection-warrior','Warrior','Protection'],
);
# Tier-sæt fra raid byttes for et token: samme slot, og klassen bestemmer hvilket
my %token = ( # slot => [Harbinger, Sentinel, Warden]
  head => [279033,279032,279031], shoulder => [279030,279029,279028], chest => [279026,279025,279024],
  hands => [279036,279035,279034], legs => [279039,279038,279037], feet => [279042,279041,279040] );
my %group = (Warrior=>0, Shaman=>0, Warlock=>0, Paladin=>1, Rogue=>1, Priest=>1, Hunter=>2, Mage=>2, Druid=>2);
my %onyHead = map { $_ => 1 } (18403, 18404, 18406); # belønninger for Head of Onyxia (18423)

# Hvor kommer itemet fra? wowtbc's source_type → [sted, slags]. Alt ukendt ender under "Open world".
my %raid = ('Hyjal Summit' => 'Hyjal Summit', 'Barrow Deeps' => 'The Barrow Deeps', "Onyxia's Lair" => "Onyxia's Lair");
my %dung = map { $_ => $_ } ('Stratholme', 'Scholomance', 'Blackrock Depths', 'Dire Maul: West', 'Dire Maul: East', 'Dire Maul: North', 'Blackmaw Hold',
  "Shaper's Terrace", "Krol'dok Stronghold", 'Alcaz Prison', 'The Drowned City', 'Maraudon', 'Razorfen Downs', 'Scarlet Monastery', "Zul'Farrak", 'Uldaman');
%dung = (%dung, 'Blackrock Spire: Upper' => 'Upper Blackrock Spire', 'Blackrock Spire: Lower' => 'Lower Blackrock Spire', 'Blackrock Spire' => 'Blackrock Spire (Upper or Lower)',
  'Dire Maul' => 'Dire Maul (any wing)', "The Temple of Atal'Hakkar" => 'Sunken Temple');
my %zone = (%dung, 'Sunken Temple' => 'Sunken Temple', 'The Shapers Terrace Forever' => "Shaper's Terrace", 'Blackmaw Hold Azshara' => 'Blackmaw Hold', 'Krol Dok Stronghold' => "Krol'dok Stronghold"); # quests i en dungeon
my %unknown;
sub place { my $x = shift; my $t = $x->{source_type} // ''; my $s = $x->{source} // ''; my $z = ($x->{other_stats} || {})->{quest_zone} // '';
  return ($raid{$t}, 'raid', $s) if $raid{$t};
  return ($dung{$t}, 'dungeon', $s) if $dung{$t};
  if ($t =~ /^Quest(?: \((\w+)\))?$/) { my $q = "Quest: $s" . ($1 ? " ($1)" : '');
    return ($raid{$z}, 'raid', $q) if $raid{$z};
    return ($zone{$z}, 'dungeon', $q) if $zone{$z};
    return ('Quests', 'other', $z ? "$q, $z" : $q); }
  return ('Crafted', 'other', $s) if $t eq 'Crafted';
  return ('Reputation', 'other', $s) if $t eq 'Reputation';
  return ('PvP vendor', 'other', $s) if $t eq 'Honor Vendor';
  return ('Tarnished Undermine Real', 'other', "$1 Reals, $s") if $t =~ /^(\d+) Tarnished Undermine Real$/;
  return ('World drops', 'other', $s) if !$t && $s eq 'World drop';
  $unknown{$t}++ if $t && $t !~ /Rare Spawn/;
  return ('Open world', 'other', join(', ', grep { $_ } $s, $t) || 'Unknown'); }

sub get { my $slug = shift; my $f = "$dir/$slug.json";
  system('curl', '-sfL', '--compressed', '--retry', '2', '-m', '60', '-o', $f, "${base}bis-list/$slug/page-data.json") == 0 or die "Kunne ikke hente $slug\n";
  open my $h, '<:raw', $f or die $!; local $/; return decode_json(<$h>)->{result}{pageContext}; }

my @gslots = ('head','neck','shoulder','back','chest','wrist','hands','waist','legs','feet','finger 1','finger 2','trinket 1','trinket 2','weapon','off hand','ranged');
my (%bis, %gear, %lists, %places, @places);
for my $i (0 .. $#specs) {
  my ($slug, $cls) = @{ $specs[$i] };
  my $c = get($slug); my $gear = $c->{bisList}{t1}{gear} or die "$slug har ingen T1-liste\n";
  my %info = map { $_->{id} => $_ } @{ $c->{gearData} };
  # Alle tre lister: pr. slot [BiS-item, nr. 1, nr. 2, … nr. 5]
  for my $ph ('t1', 'pre-raid', 'pre-raid-realistic') {
    my $gs = $c->{bisList}{$ph}{gear} or die "$slug har ingen $ph-liste\n"; my @row;
    for my $bad (grep { my $s = $_; !grep { $_ eq $s } @gslots } keys %$gs) { die "Ukendt slot: $bad\n"; }
    for my $slot (@gslots) {
      my @l = @{ $gs->{$slot} || [] }; my ($best) = grep { !$_->{alternative} } @l;
      my @ids = map { $_->{id} } @l[0 .. ($#l > 4 ? 4 : $#l)];
      push @row, @l ? [ $best ? $best->{id} : 0, @ids ] : [];
      for my $id (@{ $row[-1] }) { next if !$id || $gear{$id}; my $x = $info{$id} or die "Mangler info om $id\n";
        my ($name, $kind, $from) = place($x);
        if (!exists $places{$name}) { $places{$name} = @places; push @places, [$name, $kind]; }
        my $tok = $x->{set_id} && $raid{ $x->{source_type} // '' } && $token{ $x->{slot} // '' } ? $token{ $x->{slot} }[ $group{$cls} ] : $onyHead{$id} ? 18423 : 0;
        $gear{$id} = [$x->{name}, { uncommon => 2, rare => 3, epic => 4, legendary => 5 }->{ $x->{rarity} } // 1, $x->{icon}, $places{$name}, $from, $tok ? ($tok + 0) : ()]; }
    }
    $lists{$ph}[$i] = \@row;
  }
  my $slots = 0;
  for my $slot (sort keys %$gear) {
    $slots++; my $rank = 0;
    for my $g (@{ $gear->{$slot} }) {
      $rank++; my $id = $g->{id}; my $x = $info{$id} || {};
      if ($x->{set_id} && ($x->{source_type} // '') =~ /^(Hyjal Summit|Barrow Deeps|Onyxia's Lair)$/ && $token{ $x->{slot} // '' }) { $id = $token{ $x->{slot} }[ $group{$cls} ]; }
      elsif ($onyHead{$id}) { $id = 18423; }
      my $old = $bis{$id}{$i}; my $worn = $g->{alternative} ? 0 : 1;
      $bis{$id}{$i} = [$i, $rank, $worn] if !$old || $worn > $old->[2] || ($worn == $old->[2] && $rank < $old->[1]);
    }
  }
  die "$slug ser forkert ud ($slots slots)\n" if $slots < 12;
}
# Kun items, der findes i vores loot-tabel
open my $l, '<:utf8', 'loot/loot-data.js' or die "Kør fra repoets rod\n"; my %have = map { /^\[(\d+),/ ? ($1 => 1) : () } <$l>;
my @ids = sort { $a <=> $b } grep { $have{$_} } keys %bis;
my @t = localtime; my $date = sprintf '%04d-%02d-%02d', $t[5] + 1900, $t[4] + 1, $t[3];
sub slurp { open my $h, '<:utf8', $_[0] or return ''; local $/; my $s = <$h>; $s =~ s/\r//g; return $s; }
sub save { open my $h, '>:utf8', $_[0] or die $!; print $h $_[1]; close $h or die $!; }
my $J = JSON::PP->new->canonical;

my $bisjs = "// BiS-placeringer fra wowtbc.gg (WoW Forever, fase T1). Lavet af tools/update-bis.pl – ret ikke i hånden.\n// Dagen listerne sidst var ændret\nconst BIS_DATE = '$date';\n"
  . "// [klasse, spec, side på wowtbc.gg]\nconst BIS_SPECS = [" . join(', ', map { "['$_->[1]', '$_->[2]', '$_->[0]']" } @specs) . "];\n"
  . "// item-ID: [[spec-nummer, placering i sit slot, 1 = med i BiS-sættet], …]\nconst BIS = {\n"
  . join('', map { "$_: " . $J->encode([sort { $a->[1] <=> $b->[1] || $a->[0] <=> $b->[0] } values %{ $bis{$_} }]) . ",\n" } @ids) . "};\n";

my $old = slurp('loot/gear-data.js');
# Dato pr. spec for sidste ændring ('' = ikke ændret, siden vi begyndte at holde øje)
my @changed = $old =~ /^const GEAR_CHANGED = (\[.*\]);$/m ? @{ $J->decode($1) } : (); $changed[$_] //= '' for 0 .. $#specs;
my @new;
for my $i (0 .. $#specs) {
  my $now = join "\n", map { $J->encode($lists{$_}[$i]) } 'pre-raid', 'pre-raid-realistic', 't1';
  my $before = join "\n", map { my $ph = $_; my ($b) = $old =~ /^'\Q$ph\E': \[\n(.*?)^\],/ms; my @r = split /,\n/, $b // ''; $r[$i] // '' } 'pre-raid', 'pre-raid-realistic', 't1';
  if ($before =~ /\S/ && $before ne $now) { $changed[$i] = $date; push @new, "$specs[$i][2] $specs[$i][1]"; }
}
my $gearjs = "// BiS-lister med kilder fra wowtbc.gg (WoW Forever). Lavet af tools/update-bis.pl – ret ikke i hånden.\n// Steder: [navn, raid | dungeon | other]\nconst GEAR_PLACES = " . $J->encode(\@places) . ";\n"
  . "const GEAR_SLOTS = " . $J->encode([map { ucfirst } @gslots]) . ";\n// spec (som BIS_SPECS) → dagen dens lister sidst blev ændret\nconst GEAR_CHANGED = " . $J->encode(\@changed) . ";\n"
  . "// item-ID: [navn, kvalitet, ikon, sted, boss eller kilde, token der skal droppe]\nconst GEAR = {\n"
  . join('', map { "$_: " . $J->encode($gear{$_}) . ",\n" } sort { $a <=> $b } keys %gear)
  . "};\n// liste → spec (som BIS_SPECS) → slot (som GEAR_SLOTS) → [BiS-item, nr. 1, nr. 2, … nr. 5]\nconst GEAR_LISTS = {\n"
  . join('', map { "'$_': [\n" . join('', map { $J->encode($_) . ",\n" } @{ $lists{$_} }) . "],\n" } 't1', 'pre-raid', 'pre-raid-realistic') . "};\n";

print scalar(keys %gear), " items i alt, ", scalar(@ids), " fra raids, ", scalar(@specs), " specs\n", (map { "Ukendt kilde: $_ ($unknown{$_})\n" } sort keys %unknown);
my $bare = sub { my $s = shift; $s =~ s/^const BIS_DATE = .*\n//m; $s };
if ($bare->($bisjs) eq $bare->(slurp('loot/bis-data.js')) && $gearjs eq $old) { print "Ingen ændringer på wowtbc.gg\n"; exit; }
save('loot/bis-data.js', $bisjs); save('loot/gear-data.js', $gearjs);
# Nyt ?v= så browseren ikke bruger den gamle fil
my $html = slurp('loot/index.html'); $html =~ s/((?:bis|gear)-data\.js\?v=)(\d+)/$1 . ($2 + 1)/ge or die "Fandt ikke data-filerne i index.html\n"; save('loot/index.html', $html);
print "Ændret: ", (@new ? join(', ', @new) : 'kun item-oplysninger'), "\n";
