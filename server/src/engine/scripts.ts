export interface MatchScript {
  seed: number;
  title: string;
  teamA: string;
  teamACode: string;
  teamB: string;
  teamBCode: string;
  venue: string;
  playersA: string[]; // 11 batters (last 5 bowl)
  playersB: string[]; // 11 batters (last 5 bowl)
  bowlersA: string[]; // 5 bowlers
  bowlersB: string[]; // 5 bowlers
}

// Four seeded, deterministic fictional T20 scripts rotated forever on match "demo".
export const MATCH_SCRIPTS: MatchScript[] = [
  {
    seed: 1011,
    title: 'Mumbai Blaze vs Delhi Strikers',
    teamA: 'Mumbai Blaze',
    teamACode: 'MUM',
    teamB: 'Delhi Strikers',
    teamBCode: 'DEL',
    venue: 'Marine Drive Stadium',
    playersA: [
      'Aarav Kulkarni',
      'Rohan Deshmukh',
      'Kabir Nair',
      'Vihaan Shetty',
      'Pranav Joshi',
      'Devansh Rao',
      'Samarth Patwardhan',
      'Yashwant More',
      'Nikhil Sawant',
      'Tushar Gokhale',
      'Omkar Bhosale'
    ],
    playersB: [
      'Reyansh Malhotra',
      'Kunal Verma',
      'Harshit Bhatia',
      'Arjun Khanna',
      'Siddharth Arora',
      'Raghav Kapoor',
      'Mayank Bansal',
      'Varun Sethi',
      'Deepak Chawla',
      'Ankit Tandon',
      'Lakshay Grover'
    ],
    bowlersA: ['Omkar Bhosale', 'Tushar Gokhale', 'Nikhil Sawant', 'Yashwant More', 'Devansh Rao'],
    bowlersB: ['Lakshay Grover', 'Ankit Tandon', 'Deepak Chawla', 'Varun Sethi', 'Mayank Bansal']
  },
  {
    seed: 2027,
    title: 'Bengaluru Bolts vs Chennai Chargers',
    teamA: 'Bengaluru Bolts',
    teamACode: 'BLR',
    teamB: 'Chennai Chargers',
    teamBCode: 'CHN',
    venue: 'Garden City Arena',
    playersA: [
      'Karthik Gowda',
      'Darshan Hegde',
      'Akash Murthy',
      'Suhas Acharya',
      'Tejas Bhat',
      'Ritesh Alva',
      'Chetan Urs',
      'Manjunath Shenoy',
      'Pradeep Naik',
      'Sagar Kamath',
      'Vinay Shetty'
    ],
    playersB: [
      'Surya Natarajan',
      'Bala Subramanian',
      'Ashwin Raman',
      'Gokul Krishnan',
      'Dinesh Sundaram',
      'Harish Pillai',
      'Vignesh Iyer',
      'Santhosh Kumar',
      'Prakash Menon',
      'Naveen Raj',
      'Karthikeyan Vel'
    ],
    bowlersA: ['Vinay Shetty', 'Sagar Kamath', 'Pradeep Naik', 'Manjunath Shenoy', 'Chetan Urs'],
    bowlersB: ['Karthikeyan Vel', 'Naveen Raj', 'Prakash Menon', 'Santhosh Kumar', 'Vignesh Iyer']
  },
  {
    seed: 3049,
    title: 'Kolkata Comets vs Hyderabad Hawks',
    teamA: 'Kolkata Comets',
    teamACode: 'KOL',
    teamB: 'Hyderabad Hawks',
    teamBCode: 'HYD',
    venue: 'Hooghly Floodlights',
    playersA: [
      'Sagnik Banerjee',
      'Anirban Chatterjee',
      'Ritvik Ghosh',
      'Sourav Mukherjee',
      'Subham Sen',
      'Arka Bose',
      'Debanjan Roy',
      'Pratik Das',
      'Soham Dutta',
      'Tanmoy Pal',
      'Koustav Saha'
    ],
    playersB: [
      'Nihal Reddy',
      'Tarun Varma',
      'Sreekar Naidu',
      'Akhil Goud',
      'Chaitanya Raju',
      'Pavan Kulkarni',
      'Srinivas Rao',
      'Madhav Krishna',
      'Rakesh Teja',
      'Kiran Kumar',
      'Harsha Vardhan'
    ],
    bowlersA: ['Koustav Saha', 'Tanmoy Pal', 'Soham Dutta', 'Pratik Das', 'Debanjan Roy'],
    bowlersB: ['Harsha Vardhan', 'Kiran Kumar', 'Rakesh Teja', 'Madhav Krishna', 'Srinivas Rao']
  },
  {
    seed: 4073,
    title: 'Jaipur Jaguars vs Punjab Panthers',
    teamA: 'Jaipur Jaguars',
    teamACode: 'JPR',
    teamB: 'Punjab Panthers',
    teamBCode: 'PNJ',
    venue: 'Pink City Ground',
    playersA: [
      'Aditya Rathore',
      'Devraj Singh',
      'Keshav Sharma',
      'Piyush Gehlot',
      'Rohit Choudhary',
      'Saurabh Jangir',
      'Vivek Pareek',
      'Gaurav Khandelwal',
      'Manish Saini',
      'Harshvardhan Joshi',
      'Nitin Tanwar'
    ],
    playersB: [
      'Gurpreet Gill',
      'Harman Brar',
      'Simran Sandhu',
      'Jaskaran Dhillon',
      'Amrit Grewal',
      'Rajveer Sekhon',
      'Navjot Bajwa',
      'Taranveer Kang',
      'Kuldeep Mann',
      'Sukhwinder Virk',
      'Balraj Sidhu'
    ],
    bowlersA: ['Nitin Tanwar', 'Harshvardhan Joshi', 'Manish Saini', 'Gaurav Khandelwal', 'Vivek Pareek'],
    bowlersB: ['Balraj Sidhu', 'Sukhwinder Virk', 'Kuldeep Mann', 'Taranveer Kang', 'Navjot Bajwa']
  }
];
