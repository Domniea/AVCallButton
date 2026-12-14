"use client";

import { Box, SimpleGrid, Text, VStack } from "@chakra-ui/react";
import Link from "next/link";

import { personLabel, type WorkspaceMember } from "@av/store";
import { personInitials } from "@/lib/personInitials";

type MemberCardGridProps = {
  members: WorkspaceMember[];
  hrefForMember: (member: WorkspaceMember) => string;
};

export function MemberCardGrid({
  members,
  hrefForMember,
}: MemberCardGridProps) {
  return (
    <SimpleGrid columns={{ base: 1, sm: 2, lg: 3, xl: 4 }} gap={4}>
      {members.map((m) => {
        const name = personLabel({
          displayName: m.displayName,
          email: m.email,
          fallback: m.userId,
        });
        const role = m.roleName || m.role || `Rank ${m.roleRank}`;

        return (
          <Box
            key={m.id}
            asChild
            borderRadius="2xl"
            borderWidth="1px"
            borderColor="cardBorder"
            bg="surface"
            p={5}
            transition="box-shadow 0.15s ease, border-color 0.15s ease"
            _hover={{
              shadow: "lg",
              borderColor: "blue.200",
            }}
          >
            <Link
              href={hrefForMember(m)}
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <VStack align="stretch" gap={4}>
                <Box
                  w="52px"
                  h="52px"
                  borderRadius="xl"
                  bg="linear-gradient(145deg, #1E293B, #1E3A5F)"
                  color="white"
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  fontWeight="700"
                  fontSize="md"
                  letterSpacing="0.04em"
                >
                  {personInitials(name)}
                </Box>
                <VStack align="stretch" gap={1}>
                  <Text
                    fontSize="md"
                    fontWeight="700"
                    color="text"
                    letterSpacing="-0.02em"
                    lineClamp={1}
                  >
                    {name}
                  </Text>
                  <Text
                    fontSize="11px"
                    fontWeight="600"
                    letterSpacing="0.06em"
                    textTransform="uppercase"
                    color="gray.400"
                  >
                    {role}
                  </Text>
                  {m.email ? (
                    <Text fontSize="sm" color="gray.500" lineClamp={1} mt={1}>
                      {m.email}
                    </Text>
                  ) : null}
                </VStack>
              </VStack>
            </Link>
          </Box>
        );
      })}
    </SimpleGrid>
  );
}
