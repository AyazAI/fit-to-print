// Short statements that are plainly true or plainly silly.
(function (root) {
  const TRUE = `Fish spend most of their lives wet
A closed umbrella keeps nobody dry
Bread is easier to eat than bricks
Most chairs have never read a book
The moon has no shops or parking
Ice cream melts on a hot day
A sock is usually worn on a foot
Cows are bigger than their milk jugs
Bees can fly but pianos can not
You can not fold soup in half
Trees are quite bad at running
A week is longer than a day
Snow is colder than fresh toast
Babies are younger than grandparents
A spoon is no good for cutting wood
Sharks do not need swimming lessons
Most doors open wider than a letterbox
Elephants are heavier than sandwiches
Nobody has ever sneezed out a bicycle
A candle gets shorter as it burns
Rain falls down much more than up
Cats do not pay for their own food
You need water to make a cup of tea
Two shoes are more than one shoe
A shadow weighs less than a suitcase
Birds lay eggs and buses do not
Midnight is darker than noon
Pillows are softer than hammers
A snail would lose a race to a horse
Onions do not grow inside televisions
People usually sleep with closed eyes
The sea has more water than a bathtub
A ladder is for climbing up and down
Goats can not drive a taxi
Wet paint can leave a mark on you
Clocks do not get tired of ticking
A whale would not fit in your pocket
Carrots grow in the ground
Kings can wear crowns on their heads
A broken plate is hard to eat from
Most fires are hotter than most ponds
Your left hand is not your right hand
Penguins have never opened a bank
Paper burns more easily than stone
Glass windows let the light come in
A triangle has fewer sides than a square
Lemons taste more sour than sugar
Planes fly higher than kitchen tables
Honey is much stickier than sand
A giraffe has a longer neck than a pig
Hats are worn higher up than socks
You can hear thunder in a storm
A mouse could hide behind a sofa
Butter gets soft if you warm it
Rocks are poor at telling jokes
Dogs have more legs than ducks
Tomorrow has not happened yet
Books do not bark at the postman
An empty cup has no coffee in it
Sand is a bad thing to put in soup
Frogs jump better than wardrobes
Ten coins are worth more than none
You can not wear a river as a coat
Mountains are taller than mushrooms
A blanket can keep you warm at night
Scissors can cut a piece of paper
Apples do not have a favourite song
Winter coats are thicker than T-shirts`;
  const FALSE = `Fish ride bicycles to the office
Most carrots can speak French
The sun is made of cold spaghetti
Cows lay eggs in tall trees
A teapot is larger than a castle
Snails are faster than racing cars
Ice is best cooked in a toaster
Spiders have only one leg each
Rain is made of tiny dry stones
A minute lasts longer than a year
Elephants can hide inside a teacup
Shoes are worn on top of the ears
Every potato has a driving licence
Water is a very crunchy vegetable
Horses are born wearing trousers
You can post a house in a letterbox
Bananas are blue and made of iron
Trees walk home when it gets dark
The moon is smaller than a peanut
Cats have wings and a long trunk
A brick is a lovely soft pillow
Penguins live inside volcanoes
Soup is easy to carry in your hands
Babies are taller than their parents
Clouds are too heavy to lift off a shelf
Chairs get hungry around lunchtime
Pigs built all the bridges in the world
A pencil can swim across the sea
Fire is wet and good for washing hair
Mice eat three whales for breakfast
Doors are mostly made of warm milk
Night comes straight after breakfast
A feather is heavier than a truck
Bees make cheese in a small office
Every river flows up into the sky
Spoons grow on bushes in the spring
Dogs have six tails and no nose
A square has eleven round corners
Lions are afraid of all vegetables
You should brush your teeth with glue
Snow falls only inside warm ovens
A piano fits neatly in a wallet
Frogs wrote most of the dictionary
Grass is purple and tastes of coins
Sharks climb ladders to pick apples
Two is a bigger number than ninety
Socks can see better than eagles
A bus is a small kind of insect
Mountains move house every Tuesday
Sheep are covered in green bricks
Butter is stronger than steel
Hats can remember your birthday
Most birds are afraid of the air
An egg has four wheels and a horn
People have ears on their knees
Honey comes from angry lamp posts
The sea is dry in the middle
A candle works best under water
Ducks drive every train in Europe
Lemons are used to charge horses
Your elbow can taste chocolate
Windows are made from fresh bread
Goats invented the month of May
Stones giggle when you tickle them
A whale is lighter than a grape
Umbrellas are a kind of soup
Turtles run faster than cheetahs
Ladders are for swimming under ice`;
  const parse = (block, truth) => block.split("\n").map((text) => ({ text, truth }));
  root.SENTENCES = [...parse(TRUE, true), ...parse(FALSE, false)];
  if (typeof module !== "undefined") module.exports = root.SENTENCES;
})(typeof window === "undefined" ? globalThis : window);
