#!/usr/bin/perl
# Henter BiS-listerne (fase T1) fra wowtbc.gg og skriver loot/bis-data.js.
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

sub get { my $slug = shift; my $f = "$dir/$slug.json";
  system('curl', '-sfL', '--compressed', '--retry', '2', '-m', '60', '-o', $f, "${base}bis-list/$slug/page-data.json") == 0 or die "Kunne ikke hente $slug\n";
  open my $h, '<:raw', $f or die $!; local $/; return decode_json(<$h>)->{result}{pageContext}; }

my (%bis, %crafted);
for my $i (0 .. $#specs) {
  my ($slug, $cls) = @{ $specs[$i] };
  my $c = get($slug); my $gear = $c->{bisList}{t1}{gear} or die "$slug har ingen T1-liste\n";
  my %info = map { $_->{id} => $_ } @{ $c->{gearData} };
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
open my $o, '>:utf8', 'loot/bis-data.js' or die $!;
print $o "// BiS-placeringer fra wowtbc.gg (WoW Forever, fase T1). Lavet af tools/update-bis.pl – ret ikke i hånden.\nconst BIS_DATE = '$date';\n";
print $o "// [klasse, spec, side på wowtbc.gg]\nconst BIS_SPECS = [", join(', ', map { "['$_->[1]', '$_->[2]', '$_->[0]']" } @specs), "];\n";
print $o "// item-ID: [[spec-nummer, placering i sit slot, 1 = med i BiS-sættet], …]\nconst BIS = {\n";
print $o "$_: ", encode_json([sort { $a->[1] <=> $b->[1] || $a->[0] <=> $b->[0] } values %{ $bis{$_} }]), ",\n" for @ids;
print $o "};\n"; close $o;
print scalar(@ids), " items med BiS for ", scalar(@specs), " specs\n";
