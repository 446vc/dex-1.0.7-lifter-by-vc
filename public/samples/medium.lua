local Players = game:GetService("Players")
local player = Players.LocalPlayer
local function greet(p)
    return "Hello, " .. p.Name .. "!"
end
local scores = {10, 25, 7, 42}
table.sort(scores)
for i, v in ipairs(scores) do
    print(i, v)
end
print(greet(player))
