const args = process.argv.slice(2);

console.log(
  JSON.stringify(
    {
      cwd: process.cwd(),
      receivedArgs: args,
    },
    null,
    2
  )
);
